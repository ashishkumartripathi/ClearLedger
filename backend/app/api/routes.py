import json
from datetime import date
from decimal import Decimal
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.database import get_db
from app.models import (
    AnomalyAlert,
    Budget,
    CategorizationRule,
    Category,
    ImportBatch,
    Transaction,
)
from app.schemas import (
    AlertStatusPatch,
    AnalyticsSummaryOut,
    AnomalyAlertOut,
    BudgetChatRequest,
    BudgetChatResponse,
    BudgetOut,
    BudgetsPutRequest,
    BulkBudgetItemIn,
    CategoryOut,
    ChatStatusOut,
    ChatStatusRequest,
    CsvIngestResponse,
    CsvPreviewOut,
    CsvPreviewRow,
    DemoSeedOut,
    HeatmapOut,
    ImportBatchOut,
    MlStatusOut,
    QuickEntryParsed,
    QuickEntryRequest,
    ReapplyRulesOut,
    ReapplyRulesRequest,
    RecurringBillsOut,
    RetrainOut,
    RuleCreate,
    RuleOut,
    RulePatch,
    TransactionCategoryPatch,
    TransactionCreate,
    TransactionOut,
    TrendsOut,
)
from app.services.analytics import (
    get_analytics_heatmap,
    get_analytics_summary,
    get_analytics_trends,
    get_recurring_bills,
    month_bounds,
    parse_month_str,
)
from app.services.anomaly import evaluate_transaction_anomalies
from app.services.budget_chat import generate_budget_reply, get_chat_status
from app.services.categorizer import (
    categorize_transaction,
    get_ml_status,
    load_user_model,
    reapply_user_rules,
    retrain_user_model,
)
from app.services.demo_seed import reset_user_data, seed_demo_data
from app.services.ingestion import (
    assign_batch_dedup_hashes,
    compute_dedup_hash,
    normalize_merchant,
    parse_csv_bytes,
    parse_quick_entry,
)
from app.services.reports import generate_csv_report, generate_pdf_report, generate_xlsx_report

router = APIRouter()


def _tx_to_out(tx: Transaction) -> TransactionOut:
    return TransactionOut(
        id=tx.id,
        tx_date=tx.tx_date,
        amount=tx.amount,
        direction=tx.direction,
        raw_description=tx.raw_description,
        clean_merchant=tx.clean_merchant,
        payment_rail=tx.payment_rail,
        category_id=tx.category_id,
        category_slug=tx.category.slug if tx.category else None,
        category_name=tx.category.name if tx.category else None,
        category_color=tx.category.color_hex if tx.category else None,
        category_source=tx.category_source,
        confidence=tx.confidence,
        applied_rule_id=tx.applied_rule_id,
        explanation=tx.explanation,
        needs_review=tx.needs_review,
        import_batch_id=tx.import_batch_id,
        notes=tx.notes,
        created_at=tx.created_at,
    )


def _rule_to_out(rule: CategorizationRule) -> RuleOut:
    return RuleOut(
        id=rule.id,
        priority=rule.priority,
        match_field=rule.match_field,
        match_type=rule.match_type,
        pattern=rule.pattern,
        min_amount=rule.min_amount,
        max_amount=rule.max_amount,
        target_category_id=rule.target_category_id,
        target_category_name=rule.target_category.name if rule.target_category else None,
        target_category_color=rule.target_category.color_hex if rule.target_category else None,
        hit_count=rule.hit_count,
        is_active=rule.is_active,
        created_at=rule.created_at,
    )


@router.get("/health")
def health_check():
    return {"status": "ok", "app": settings.app_name}


# --- Demo Seed / Reset ---

@router.post("/demo/seed", response_model=DemoSeedOut)
def seed_demo(db: Session = Depends(get_db)):
    return seed_demo_data(db, settings.default_user_id)


@router.delete("/demo/reset")
def reset_demo(db: Session = Depends(get_db)):
    reset_user_data(db, settings.default_user_id)
    return {"status": "reset"}


# --- CSV Ingestion & Batches ---

@router.post("/ingest/csv", response_model=CsvIngestResponse)
async def ingest_csv(
    file: UploadFile = File(...),
    mode: Literal["preview", "commit"] = Form("commit"),
    date_col: Optional[str] = Form(None),
    description_col: Optional[str] = Form(None),
    amount_col: Optional[str] = Form(None),
    debit_col: Optional[str] = Form(None),
    credit_col: Optional[str] = Form(None),
    db: Session = Depends(get_db),
):
    user_id = settings.default_user_id
    content = await file.read()
    try:
        parsed_rows, detected_cols = parse_csv_bytes(
            content,
            date_col=date_col or None,
            description_col=description_col or None,
            amount_col=amount_col or None,
            debit_col=debit_col or None,
            credit_col=credit_col or None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    hashes = assign_batch_dedup_hashes(user_id, parsed_rows)
    existing_hashes = set()
    if hashes:
        existing_hashes = {
            r[0]
            for r in db.query(Transaction.dedup_hash)
            .filter(Transaction.user_id == user_id, Transaction.dedup_hash.in_(hashes))
            .all()
        }

    ml_model = load_user_model(user_id)
    is_commit = mode == "commit"
    preview_rows: list[CsvPreviewRow] = []
    needs_review_count = 0
    rows_deduped = 0
    rows_inserted = 0
    alerts_created = 0

    batch: Optional[ImportBatch] = None
    if is_commit:
        batch = ImportBatch(
            user_id=user_id,
            filename=file.filename or "upload.csv",
            rows_total=len(parsed_rows),
            rows_inserted=0,
            rows_deduped=0,
        )
        db.add(batch)
        db.flush()

    seen_in_batch: set[str] = set()
    inserted_txs: list[Transaction] = []

    for row, d_hash in zip(parsed_rows, hashes):
        is_dup = d_hash in existing_hashes or d_hash in seen_in_batch
        seen_in_batch.add(d_hash)

        cat_res = categorize_transaction(
            db=db,
            user_id=user_id,
            tx_date=row.tx_date,
            amount=row.amount,
            direction=row.direction,
            clean_merchant=row.clean_merchant,
            raw_description=row.raw_description,
            increment_rule_hit=(is_commit and not is_dup),
            ml_model=ml_model,
        )

        if is_dup:
            rows_deduped += 1
        else:
            if cat_res.needs_review:
                needs_review_count += 1
            if is_commit and batch is not None:
                tx = Transaction(
                    user_id=user_id,
                    tx_date=row.tx_date,
                    amount=row.amount,
                    direction=row.direction,
                    raw_description=row.raw_description,
                    clean_merchant=row.clean_merchant,
                    payment_rail=row.payment_rail,
                    category_id=cat_res.category_id,
                    category_source=cat_res.category_source,
                    confidence=cat_res.confidence,
                    applied_rule_id=cat_res.applied_rule_id,
                    explanation=cat_res.explanation,
                    needs_review=cat_res.needs_review,
                    dedup_hash=d_hash,
                    import_batch_id=batch.id,
                )
                db.add(tx)
                inserted_txs.append(tx)
                rows_inserted += 1

        if len(preview_rows) < 50:
            preview_rows.append(
                CsvPreviewRow(
                    tx_date=row.tx_date,
                    amount=row.amount,
                    direction=row.direction,
                    raw_description=row.raw_description,
                    clean_merchant=row.clean_merchant,
                    payment_rail=row.payment_rail,
                    category_id=cat_res.category_id,
                    category_name=cat_res.category_name,
                    category_source=cat_res.category_source,
                    confidence=cat_res.confidence,
                    explanation=cat_res.explanation,
                    needs_review=cat_res.needs_review,
                    is_duplicate=is_dup,
                )
            )

    if is_commit and batch is not None:
        db.flush()
        for tx in inserted_txs:
            new_alerts = evaluate_transaction_anomalies(db, tx)
            alerts_created += len(new_alerts)

        batch.rows_inserted = rows_inserted
        batch.rows_deduped = rows_deduped
        db.commit()
        db.refresh(batch)

    headers = detected_cols.pop("headers", [])
    return CsvIngestResponse(
        mode=mode,
        filename=file.filename or "upload.csv",
        rows_total=len(parsed_rows),
        rows_inserted=rows_inserted,
        rows_deduped=rows_deduped,
        needs_review_count=needs_review_count,
        alerts_created=alerts_created,
        batch=ImportBatchOut.model_validate(batch) if batch else None,
        detected_columns=detected_cols,
        headers=headers,
        preview_rows=preview_rows,
    )


@router.post("/ingest/csv/preview", response_model=CsvPreviewOut)
async def preview_csv(
    file: UploadFile = File(...),
    date_col: Optional[str] = Form(None),
    description_col: Optional[str] = Form(None),
    amount_col: Optional[str] = Form(None),
    debit_col: Optional[str] = Form(None),
    credit_col: Optional[str] = Form(None),
    db: Session = Depends(get_db),
):
    user_id = settings.default_user_id
    content = await file.read()
    try:
        parsed_rows, detected_cols = parse_csv_bytes(
            content,
            date_col=date_col or None,
            description_col=description_col or None,
            amount_col=amount_col or None,
            debit_col=debit_col or None,
            credit_col=credit_col or None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    headers = detected_cols.pop("headers", [])
    hashes = assign_batch_dedup_hashes(user_id, parsed_rows[:5])
    existing_hashes = set()
    if hashes:
        existing_hashes = {
            r[0]
            for r in db.query(Transaction.dedup_hash)
            .filter(Transaction.user_id == user_id, Transaction.dedup_hash.in_(hashes))
            .all()
        }

    ml_model = load_user_model(user_id)
    preview_rows: list[CsvPreviewRow] = []
    for row, d_hash in zip(parsed_rows[:5], hashes):
        cat_res = categorize_transaction(
            db=db,
            user_id=user_id,
            tx_date=row.tx_date,
            amount=row.amount,
            direction=row.direction,
            clean_merchant=row.clean_merchant,
            raw_description=row.raw_description,
            increment_rule_hit=False,
            ml_model=ml_model,
        )
        preview_rows.append(
            CsvPreviewRow(
                tx_date=row.tx_date,
                amount=row.amount,
                direction=row.direction,
                raw_description=row.raw_description,
                clean_merchant=row.clean_merchant,
                payment_rail=row.payment_rail,
                category_id=cat_res.category_id,
                category_name=cat_res.category_name,
                category_source=cat_res.category_source,
                confidence=cat_res.confidence,
                explanation=cat_res.explanation,
                needs_review=cat_res.needs_review,
                is_duplicate=d_hash in existing_hashes,
            )
        )

    return CsvPreviewOut(
        filename=file.filename or "upload.csv",
        rows_total=len(parsed_rows),
        headers=headers,
        detected_columns=detected_cols,
        preview_rows=preview_rows,
    )


@router.get("/ingest/batches", response_model=list[ImportBatchOut])
def list_batches(db: Session = Depends(get_db)):
    return (
        db.query(ImportBatch)
        .filter(ImportBatch.user_id == settings.default_user_id)
        .order_by(ImportBatch.created_at.desc(), ImportBatch.id.desc())
        .all()
    )


@router.delete("/ingest/batches/{batch_id}")
def delete_batch(batch_id: int, db: Session = Depends(get_db)):
    batch = (
        db.query(ImportBatch)
        .filter(ImportBatch.id == batch_id, ImportBatch.user_id == settings.default_user_id)
        .first()
    )
    if not batch:
        raise HTTPException(status_code=404, detail="Import batch not found")
    db.delete(batch)
    db.commit()
    return {"status": "deleted", "batch_id": batch_id}


# --- Transactions & Quick Entry ---

@router.get("/transactions/quick/parse", response_model=QuickEntryParsed)
def parse_quick_entry_preview(text: str = Query(..., min_length=1), db: Session = Depends(get_db)):
    user_id = settings.default_user_id
    parsed = parse_quick_entry(text)
    amt = parsed["amount"] or Decimal("0.00")
    cat_res = categorize_transaction(
        db=db,
        user_id=user_id,
        tx_date=parsed["tx_date"],
        amount=amt,
        direction=parsed["direction"],
        clean_merchant=parsed["clean_merchant"],
        raw_description=parsed["raw_description"],
        increment_rule_hit=False,
    )
    return QuickEntryParsed(
        tx_date=parsed["tx_date"],
        amount=parsed["amount"],
        clean_merchant=parsed["clean_merchant"],
        raw_description=parsed["raw_description"],
        direction=parsed["direction"],
        suggested_category_id=cat_res.category_id,
        suggested_category_name=cat_res.category_name,
        confidence=cat_res.confidence,
        explanation=cat_res.explanation,
    )


@router.post("/transactions/quick", response_model=TransactionOut)
def create_quick_transaction(payload: QuickEntryRequest, db: Session = Depends(get_db)):
    user_id = settings.default_user_id
    parsed = parse_quick_entry(payload.text)
    if parsed["amount"] is None or parsed["amount"] <= 0:
        raise HTTPException(status_code=400, detail="Could not parse a positive amount from quick entry.")

    direction = payload.direction or parsed["direction"]
    amt = parsed["amount"].quantize(Decimal("0.01"))
    clean_merchant = parsed["clean_merchant"]
    raw_desc = parsed["raw_description"]
    tx_dt = parsed["tx_date"]

    if payload.category_id is not None:
        cat = db.get(Category, payload.category_id)
        if not cat:
            raise HTTPException(status_code=404, detail="Category not found")
        cat_id = cat.id
        cat_source = "user_manual"
        confidence = 1.0
        applied_rule_id = None
        explanation = "Manually selected during quick entry"
        needs_review = False
    else:
        cat_res = categorize_transaction(
            db=db,
            user_id=user_id,
            tx_date=tx_dt,
            amount=amt,
            direction=direction,
            clean_merchant=clean_merchant,
            raw_description=raw_desc,
            increment_rule_hit=True,
        )
        cat_id = cat_res.category_id
        cat_source = cat_res.category_source
        confidence = cat_res.confidence
        applied_rule_id = cat_res.applied_rule_id
        explanation = cat_res.explanation
        needs_review = cat_res.needs_review

    existing_count = (
        db.query(func.count(Transaction.id))
        .filter(
            Transaction.user_id == user_id,
            Transaction.tx_date == tx_dt,
            Transaction.amount == amt,
            Transaction.direction == direction,
            Transaction.clean_merchant == clean_merchant,
        )
        .scalar()
        or 0
    )
    d_hash = compute_dedup_hash(user_id, tx_dt, amt, direction, clean_merchant, int(existing_count))

    tx = Transaction(
        user_id=user_id,
        tx_date=tx_dt,
        amount=amt,
        direction=direction,
        raw_description=raw_desc,
        clean_merchant=clean_merchant,
        payment_rail=None,
        category_id=cat_id,
        category_source=cat_source,
        confidence=confidence,
        applied_rule_id=applied_rule_id,
        explanation=explanation,
        needs_review=needs_review,
        dedup_hash=d_hash,
    )
    db.add(tx)
    db.flush()
    evaluate_transaction_anomalies(db, tx)
    db.commit()
    db.refresh(tx)
    return _tx_to_out(tx)


@router.post("/transactions", response_model=TransactionOut)
def create_transaction(payload: TransactionCreate, db: Session = Depends(get_db)):
    user_id = settings.default_user_id
    amt = Decimal(str(payload.amount)).quantize(Decimal("0.01"))
    clean_merchant, rail = normalize_merchant(payload.raw_description)

    if payload.category_id is not None:
        cat = db.get(Category, payload.category_id)
        if not cat:
            raise HTTPException(status_code=404, detail="Category not found")
        cat_id = cat.id
        cat_source = "user_manual"
        confidence = 1.0
        applied_rule_id = None
        explanation = "Manually assigned on entry"
        needs_review = False
    else:
        cat_res = categorize_transaction(
            db=db,
            user_id=user_id,
            tx_date=payload.tx_date,
            amount=amt,
            direction=payload.direction,
            clean_merchant=clean_merchant,
            raw_description=payload.raw_description,
            increment_rule_hit=True,
        )
        cat_id = cat_res.category_id
        cat_source = cat_res.category_source
        confidence = cat_res.confidence
        applied_rule_id = cat_res.applied_rule_id
        explanation = cat_res.explanation
        needs_review = cat_res.needs_review

    existing_count = (
        db.query(func.count(Transaction.id))
        .filter(
            Transaction.user_id == user_id,
            Transaction.tx_date == payload.tx_date,
            Transaction.amount == amt,
            Transaction.direction == payload.direction,
            Transaction.clean_merchant == clean_merchant,
        )
        .scalar()
        or 0
    )
    d_hash = compute_dedup_hash(
        user_id, payload.tx_date, amt, payload.direction, clean_merchant, int(existing_count)
    )

    tx = Transaction(
        user_id=user_id,
        tx_date=payload.tx_date,
        amount=amt,
        direction=payload.direction,
        raw_description=payload.raw_description,
        clean_merchant=clean_merchant,
        payment_rail=rail,
        category_id=cat_id,
        category_source=cat_source,
        confidence=confidence,
        applied_rule_id=applied_rule_id,
        explanation=explanation,
        needs_review=needs_review,
        dedup_hash=d_hash,
        notes=payload.notes,
    )
    db.add(tx)
    db.flush()
    evaluate_transaction_anomalies(db, tx)
    db.commit()
    db.refresh(tx)
    return _tx_to_out(tx)


@router.get("/transactions", response_model=list[TransactionOut])
def list_transactions(
    month: Optional[str] = Query(None),
    category_id: Optional[int] = Query(None),
    needs_review: Optional[bool] = Query(None),
    q: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Transaction)
        .options(joinedload(Transaction.category))
        .filter(Transaction.user_id == settings.default_user_id)
    )
    if month:
        try:
            _, y, m = parse_month_str(month)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        start, end, _ = month_bounds(y, m)
        query = query.filter(Transaction.tx_date >= start, Transaction.tx_date <= end)
    if category_id is not None:
        query = query.filter(Transaction.category_id == category_id)
    if needs_review is not None:
        query = query.filter(Transaction.needs_review.is_(needs_review))
    if q and q.strip():
        like = f"%{q.strip().lower()}%"
        query = query.filter(
            func.lower(Transaction.clean_merchant).like(like)
            | func.lower(Transaction.raw_description).like(like)
        )

    txs = query.order_by(Transaction.tx_date.desc(), Transaction.id.desc()).limit(limit).all()
    return [_tx_to_out(tx) for tx in txs]


@router.patch("/transactions/{tx_id}/category", response_model=TransactionOut)
def update_transaction_category(
    tx_id: int,
    payload: TransactionCategoryPatch,
    db: Session = Depends(get_db),
):
    user_id = settings.default_user_id
    tx = (
        db.query(Transaction)
        .options(joinedload(Transaction.category))
        .filter(Transaction.id == tx_id, Transaction.user_id == user_id)
        .first()
    )
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")

    cat = db.get(Category, payload.category_id)
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found")

    tx.category_id = cat.id
    tx.category_source = "user_manual"
    tx.confidence = 1.0
    tx.needs_review = False
    tx.explanation = f"Manually assigned to '{cat.name}'"

    if payload.remember_merchant and tx.clean_merchant:
        existing_rule = (
            db.query(CategorizationRule)
            .filter(
                CategorizationRule.user_id == user_id,
                CategorizationRule.match_field == "clean_merchant",
                CategorizationRule.pattern == tx.clean_merchant,
            )
            .first()
        )
        if existing_rule:
            existing_rule.target_category_id = cat.id
            existing_rule.is_active = True
            existing_rule.hit_count += 1
            tx.applied_rule_id = existing_rule.id
        else:
            rule = CategorizationRule(
                user_id=user_id,
                priority=25,
                match_field="clean_merchant",
                match_type=payload.match_type,
                pattern=tx.clean_merchant,
                target_category_id=cat.id,
                hit_count=1,
                is_active=True,
            )
            db.add(rule)
            db.flush()
            tx.applied_rule_id = rule.id
        tx.explanation = f"Manually assigned to '{cat.name}' and saved rule for '{tx.clean_merchant}'"

    db.commit()
    db.refresh(tx)
    return _tx_to_out(tx)


@router.delete("/transactions/{tx_id}")
def delete_transaction(tx_id: int, db: Session = Depends(get_db)):
    tx = (
        db.query(Transaction)
        .filter(Transaction.id == tx_id, Transaction.user_id == settings.default_user_id)
        .first()
    )
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    db.delete(tx)
    db.commit()
    return {"status": "deleted", "id": tx_id}


# --- Rules ---

@router.get("/rules", response_model=list[RuleOut])
def list_rules(db: Session = Depends(get_db)):
    rules = (
        db.query(CategorizationRule)
        .options(joinedload(CategorizationRule.target_category))
        .filter(CategorizationRule.user_id == settings.default_user_id)
        .order_by(CategorizationRule.priority.asc(), CategorizationRule.id.asc())
        .all()
    )
    return [_rule_to_out(r) for r in rules]


@router.post("/rules", response_model=RuleOut)
def create_rule(payload: RuleCreate, db: Session = Depends(get_db)):
    cat = db.get(Category, payload.target_category_id)
    if not cat:
        raise HTTPException(status_code=404, detail="Target category not found")
    rule = CategorizationRule(
        user_id=settings.default_user_id,
        priority=payload.priority,
        match_field=payload.match_field,
        match_type=payload.match_type,
        pattern=payload.pattern,
        min_amount=payload.min_amount,
        max_amount=payload.max_amount,
        target_category_id=payload.target_category_id,
        is_active=payload.is_active,
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return _rule_to_out(rule)


@router.patch("/rules/{rule_id}", response_model=RuleOut)
def update_rule(rule_id: int, payload: RulePatch, db: Session = Depends(get_db)):
    rule = (
        db.query(CategorizationRule)
        .options(joinedload(CategorizationRule.target_category))
        .filter(
            CategorizationRule.id == rule_id,
            CategorizationRule.user_id == settings.default_user_id,
        )
        .first()
    )
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    data = payload.model_dump(exclude_unset=True)
    if "target_category_id" in data and not db.get(Category, data["target_category_id"]):
        raise HTTPException(status_code=404, detail="Target category not found")

    for k, v in data.items():
        setattr(rule, k, v)
    db.commit()
    db.refresh(rule)
    return _rule_to_out(rule)


@router.delete("/rules/{rule_id}")
def delete_rule(rule_id: int, db: Session = Depends(get_db)):
    rule = (
        db.query(CategorizationRule)
        .filter(
            CategorizationRule.id == rule_id,
            CategorizationRule.user_id == settings.default_user_id,
        )
        .first()
    )
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    db.delete(rule)
    db.commit()
    return {"status": "deleted", "id": rule_id}


@router.post("/rules/reapply", response_model=ReapplyRulesOut)
def reapply_rules(
    payload: ReapplyRulesRequest = ReapplyRulesRequest(),
    db: Session = Depends(get_db),
):
    updated = reapply_user_rules(db, settings.default_user_id, scope=payload.scope)
    return ReapplyRulesOut(updated_count=updated)


# --- ML Retrain & Status ---

@router.post("/ml/retrain", response_model=RetrainOut)
def retrain_ml(db: Session = Depends(get_db)):
    return retrain_user_model(db, settings.default_user_id)


@router.get("/ml/status", response_model=MlStatusOut)
def ml_status(db: Session = Depends(get_db)):
    return get_ml_status(db, settings.default_user_id)


# --- Categories & Budgets ---

@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return (
        db.query(Category)
        .filter((Category.user_id.is_(None)) | (Category.user_id == settings.default_user_id))
        .order_by(Category.id.asc())
        .all()
    )


@router.get("/budgets", response_model=list[BudgetOut])
def list_budgets(db: Session = Depends(get_db)):
    budgets = (
        db.query(Budget)
        .options(joinedload(Budget.category))
        .filter(Budget.user_id == settings.default_user_id)
        .all()
    )
    return [
        BudgetOut(
            id=b.id,
            category_id=b.category_id,
            category_slug=b.category.slug,
            category_name=b.category.name,
            category_color=b.category.color_hex,
            monthly_limit=b.monthly_limit,
            warn_pct=b.warn_pct,
            alert_pct=b.alert_pct,
            rollover_enabled=b.rollover_enabled,
        )
        for b in budgets
    ]


@router.put("/budgets", response_model=list[BudgetOut])
def upsert_budgets(payload: BudgetsPutRequest, db: Session = Depends(get_db)):
    user_id = settings.default_user_id
    for item in payload.budgets:
        cat = db.get(Category, item.category_id)
        if not cat:
            raise HTTPException(status_code=404, detail=f"Category {item.category_id} not found")
        existing = (
            db.query(Budget)
            .filter(Budget.user_id == user_id, Budget.category_id == item.category_id)
            .first()
        )
        if existing:
            existing.monthly_limit = item.monthly_limit
            existing.warn_pct = item.warn_pct
            existing.alert_pct = item.alert_pct
            existing.rollover_enabled = item.rollover_enabled
        else:
            db.add(
                Budget(
                    user_id=user_id,
                    category_id=item.category_id,
                    monthly_limit=item.monthly_limit,
                    warn_pct=item.warn_pct,
                    alert_pct=item.alert_pct,
                    rollover_enabled=item.rollover_enabled,
                )
            )
    db.commit()
    return list_budgets(db)


@router.post("/budgets/bulk", response_model=list[BudgetOut])
def bulk_upsert_budgets(items: list[BulkBudgetItemIn], db: Session = Depends(get_db)):
    user_id = settings.default_user_id
    for item in items:
        cat = db.get(Category, item.category_id)
        if not cat:
            raise HTTPException(status_code=404, detail=f"Category {item.category_id} not found")
        existing = (
            db.query(Budget)
            .filter(Budget.user_id == user_id, Budget.category_id == item.category_id)
            .first()
        )
        if existing:
            existing.monthly_limit = item.monthly_limit
        else:
            db.add(
                Budget(
                    user_id=user_id,
                    category_id=item.category_id,
                    monthly_limit=item.monthly_limit,
                    warn_pct=0.75,
                    alert_pct=0.90,
                    rollover_enabled=False,
                )
            )
    db.commit()
    return list_budgets(db)


# --- AI Budget Planner Chatbot ---

@router.post("/chat/budget", response_model=BudgetChatResponse)
def chat_budget(payload: BudgetChatRequest, db: Session = Depends(get_db)):
    norm_month, _, _ = parse_month_str(payload.month)
    history = [{"role": t.role, "content": t.content} for t in payload.history[-12:]]
    return generate_budget_reply(
        db=db,
        user_id=settings.default_user_id,
        message=payload.message,
        month=norm_month,
        history=history,
        provider=payload.provider,
        api_key=payload.api_key,
        model=payload.model,
    )


@router.post("/chat/status", response_model=ChatStatusOut)
def chat_status(payload: ChatStatusRequest):
    return get_chat_status(provider=payload.provider, api_key=payload.api_key)


# --- Analytics ---

@router.get("/analytics/summary", response_model=AnalyticsSummaryOut)
def analytics_summary(month: Optional[str] = Query(None), db: Session = Depends(get_db)):
    try:
        return get_analytics_summary(db, settings.default_user_id, month)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/analytics/trends", response_model=TrendsOut)
def analytics_trends(months: int = Query(6, ge=1, le=24), db: Session = Depends(get_db)):
    return get_analytics_trends(db, settings.default_user_id, months)


@router.get("/analytics/heatmap", response_model=HeatmapOut)
def analytics_heatmap(month: Optional[str] = Query(None), db: Session = Depends(get_db)):
    try:
        return get_analytics_heatmap(db, settings.default_user_id, month)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/analytics/recurring", response_model=RecurringBillsOut)
def analytics_recurring(db: Session = Depends(get_db)):
    return get_recurring_bills(db, settings.default_user_id)


# --- Alerts ---

@router.get("/alerts", response_model=list[AnomalyAlertOut])
def list_alerts(
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    query = (
        db.query(AnomalyAlert)
        .options(joinedload(AnomalyAlert.transaction).joinedload(Transaction.category))
        .filter(AnomalyAlert.user_id == settings.default_user_id)
    )
    if status:
        query = query.filter(AnomalyAlert.status == status)
    alerts = query.order_by(AnomalyAlert.created_at.desc(), AnomalyAlert.id.desc()).all()
    out = []
    for a in alerts:
        tx = a.transaction
        out.append(
            AnomalyAlertOut(
                id=a.id,
                transaction_id=a.transaction_id,
                tx_date=tx.tx_date,
                tx_amount=tx.amount,
                clean_merchant=tx.clean_merchant,
                raw_description=tx.raw_description,
                category_name=tx.category.name if tx.category else "Uncategorized",
                alert_type=a.alert_type,
                severity=a.severity,
                baseline_metric=a.baseline_metric,
                reasons=json.loads(a.reasons_json or "[]"),
                message=a.message,
                status=a.status,
                created_at=a.created_at,
            )
        )
    return out


@router.patch("/alerts/{alert_id}", response_model=AnomalyAlertOut)
def update_alert_status(
    alert_id: int,
    payload: AlertStatusPatch,
    db: Session = Depends(get_db),
):
    alert = (
        db.query(AnomalyAlert)
        .options(joinedload(AnomalyAlert.transaction).joinedload(Transaction.category))
        .filter(AnomalyAlert.id == alert_id, AnomalyAlert.user_id == settings.default_user_id)
        .first()
    )
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = payload.status
    db.commit()
    db.refresh(alert)
    tx = alert.transaction
    return AnomalyAlertOut(
        id=alert.id,
        transaction_id=alert.transaction_id,
        tx_date=tx.tx_date,
        tx_amount=tx.amount,
        clean_merchant=tx.clean_merchant,
        raw_description=tx.raw_description,
        category_name=tx.category.name if tx.category else "Uncategorized",
        alert_type=alert.alert_type,
        severity=alert.severity,
        baseline_metric=alert.baseline_metric,
        reasons=json.loads(alert.reasons_json or "[]"),
        message=alert.message,
        status=alert.status,
        created_at=alert.created_at,
    )


# --- Reports Export ---

@router.get("/reports/export")
def export_report(
    month: Optional[str] = Query(None),
    fmt: Literal["xlsx", "csv", "pdf"] = Query("xlsx"),
    db: Session = Depends(get_db),
):
    user_id = settings.default_user_id
    try:
        if fmt == "csv":
            data, filename = generate_csv_report(db, user_id, month)
            media_type = "text/csv; charset=utf-8"
        elif fmt == "xlsx":
            data, filename = generate_xlsx_report(db, user_id, month)
            media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        else:
            data, filename = generate_pdf_report(db, user_id, month)
            media_type = "application/pdf"
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return Response(
        content=data,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
