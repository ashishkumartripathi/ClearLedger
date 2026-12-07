from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import AnomalyAlert, Budget, CategorizationRule, Category, ImportBatch, Transaction
from app.services.anomaly import evaluate_transaction_anomalies
from app.services.categorizer import categorize_transaction, retrain_user_model
from app.services.ingestion import compute_dedup_hash, normalize_merchant


def reset_user_data(db: Session, user_id: int) -> None:
    """Clear all user transactions, batches, rules, budgets, alerts, and ML artifacts."""
    db.query(AnomalyAlert).filter(AnomalyAlert.user_id == user_id).delete(synchronize_session=False)
    db.query(Transaction).filter(Transaction.user_id == user_id).delete(synchronize_session=False)
    db.query(ImportBatch).filter(ImportBatch.user_id == user_id).delete(synchronize_session=False)
    db.query(CategorizationRule).filter(CategorizationRule.user_id == user_id).delete(synchronize_session=False)
    db.query(Budget).filter(Budget.user_id == user_id).delete(synchronize_session=False)
    db.commit()

    artifact = settings.artifacts_dir / f"categorizer_user_{user_id}.joblib"
    if artifact.exists():
        artifact.unlink(missing_ok=True)


def seed_demo_data(db: Session, user_id: int) -> dict:
    """Load 90 days of realistic messy Indian bank/UPI + global sample transactions."""
    reset_user_data(db, user_id)

    cats = {
        c.slug: c
        for c in db.query(Category)
        .filter((Category.user_id.is_(None)) | (Category.user_id == user_id))
        .all()
    }

    # Sample Budgets
    budget_specs = [
        ("food_dining", Decimal("8000.00")),
        ("groceries", Decimal("9000.00")),
        ("transport", Decimal("4500.00")),
        ("utilities", Decimal("3500.00")),
        ("subscriptions", Decimal("2500.00")),
        ("shopping", Decimal("7500.00")),
        ("health", Decimal("3000.00")),
        ("housing", Decimal("22000.00")),
    ]
    budgets_created = 0
    for slug, limit_amt in budget_specs:
        if slug in cats:
            db.add(
                Budget(
                    user_id=user_id,
                    category_id=cats[slug].id,
                    monthly_limit=limit_amt,
                    warn_pct=0.75,
                    alert_pct=0.90,
                    rollover_enabled=False,
                )
            )
            budgets_created += 1

    # Sample Tier-1 User Rules
    rule_specs = [
        (10, "clean_merchant", "contains", "blue tokai", "food_dining"),
        (20, "clean_merchant", "contains", "acme tech", "income"),
    ]
    rules_created = 0
    for prio, field, mtype, pat, slug in rule_specs:
        if slug in cats:
            db.add(
                CategorizationRule(
                    user_id=user_id,
                    priority=prio,
                    match_field=field,
                    match_type=mtype,
                    pattern=pat,
                    target_category_id=cats[slug].id,
                    is_active=True,
                )
            )
            rules_created += 1
    db.flush()

    today = date.today()
    batch = ImportBatch(
        user_id=user_id,
        filename="demo_90d_statement.csv",
        rows_total=0,
        rows_inserted=0,
        rows_deduped=0,
    )
    db.add(batch)
    db.flush()

    raw_entries: list[tuple[date, Decimal, str, str]] = []

    # 6 full months of salary, rent, utilities, subscriptions + varied monthly discretionary spend
    for m_offset in (5, 4, 3, 2, 1, 0):
        base = today.replace(day=1) - timedelta(days=30 * m_offset)
        sal_dt = min(base.replace(day=1), today)
        rent_dt = min(base.replace(day=3), today)
        net_dt = min(base.replace(day=5), today)
        airtel_dt = min(base.replace(day=7), today)

        raw_entries.append((sal_dt, Decimal("95000.00"), "credit", "NEFT CR-HDFC0001-ACME TECH SOLUTIONS SALARY"))
        raw_entries.append((rent_dt, Decimal("22000.00"), "debit", "IMPS/392811/RENT TRANSFER LANDLORD/BLR"))
        raw_entries.append((net_dt, Decimal("649.00"), "debit", "POS 4111XXXX9921 NETFLIX.COM MUM"))
        raw_entries.append((airtel_dt, Decimal("799.00"), "debit", "UPI/P2M/771920/AIRTEL POSTPAID/pay"))

        # Add baseline monthly groceries, dining, transport, and shopping for months 3..5 so 6-month trend is full
        if m_offset >= 3:
            groc_dt = min(base.replace(day=10), today)
            food_dt = min(base.replace(day=14), today)
            cab_dt = min(base.replace(day=18), today)
            shop_dt = min(base.replace(day=22), today)
            raw_entries.append((groc_dt, Decimal(str(1400 + m_offset * 120)), "debit", "UPI/P2M/442180/BIGBASKET/pay"))
            raw_entries.append((food_dt, Decimal(str(450 + m_offset * 40)), "debit", "UPI/P2M/394801/SWIGGY*BLR/pay"))
            raw_entries.append((cab_dt, Decimal(str(310 + m_offset * 25)), "debit", "UPI/P2M/991011/UBER INDIA/pay"))
            raw_entries.append((shop_dt, Decimal(str(1250 + m_offset * 150)), "debit", "POS 4111XXXX1234 AMZN MKTP IN"))

    # Regular 90-day daily/weekly expenses
    daily_templates = [
        (82, "320.00", "debit", "UPI/P2M/394812/SWIGGY*BLR/pay"),
        (78, "1450.00", "debit", "UPI/P2M/442190/BIGBASKET/pay"),
        (74, "280.00", "debit", "UPI/P2M/991021/UBER INDIA/pay"),
        (70, "380.00", "debit", "POS 4111XXXX1234 BLUE TOKAI COFFEE BLR"),
        (66, "540.00", "debit", "UPI/P2M/882104/ZOMATO*MUM/pay"),
        (62, "1290.00", "debit", "POS 4111XXXX1234 AMZN MKTP IN"),
        (58, "920.00", "debit", "UPI/P2M/331209/BLINKIT GROCERIES/pay"),
        (54, "410.00", "debit", "UPI/P2M/118923/APOLLO PHARMACY/pay"),
        (50, "340.00", "debit", "UPI/P2M/394813/SWIGGY*BLR/pay"),
        (46, "260.00", "debit", "UPI/P2M/991022/UBER INDIA/pay"),
        (42, "1680.00", "debit", "UPI/P2M/442191/BIGBASKET/pay"),
        (38, "360.00", "debit", "POS 4111XXXX1234 BLUE TOKAI COFFEE BLR"),
        (34, "490.00", "debit", "UPI/P2M/882105/ZOMATO*MUM/pay"),
        (30, "1499.00", "debit", "POS 4111XXXX1234 FLIPKART INTERNET"),
        (26, "1150.00", "debit", "UPI/P2M/331210/ZEPTO/pay"),
        (22, "310.00", "debit", "UPI/P2M/991023/UBER INDIA/pay"),
        (19, "420.00", "debit", "UPI/P2M/394814/SWIGGY*BLR/pay"),
        (16, "740.00", "debit", "UPI/P2M/118924/TATA 1MG PHARMACY/pay"),
        (14, "1390.00", "debit", "UPI/P2M/442192/BIGBASKET/pay"),
        (12, "390.00", "debit", "POS 4111XXXX1234 BLUE TOKAI COFFEE BLR"),
        (10, "499.00", "debit", "POS 4111XXXX1234 UDEMY COURSE"),
        (8, "295.00", "debit", "UPI/P2M/991024/OLA CABS/pay"),
        # 1 Duplicate charge within 24 hours (same merchant + exact amount)
        (6, "380.00", "debit", "POS 4111XXXX1234 BLUE TOKAI COFFEE BLR"),
        (6, "380.00", "debit", "POS 4111XXXX1234 BLUE TOKAI COFFEE BLR"),
        # 2 Spending spikes (MAD outliers against >=5 prior txs)
        (4, "4850.00", "debit", "UPI/P2M/882199/ZOMATO*GOURMET/pay"),
        (3, "8900.00", "debit", "POS 4111XXXX1234 AMZN MKTP IN ELECTRONICS"),
        # Low-confidence / uncategorized items for the 10-second Triage Deck
        (2, "1250.00", "debit", "UPI/P2A/771234/RAHUL SHARMA/pay"),
        (1, "640.00", "debit", "POS 5212XXXX8891 SHREE GANESH ENTERPRISES"),
        (0, "450.00", "debit", "UPI/P2A/908112/KIRANA CORNER/pay"),
    ]

    for days_ago, amt_str, direction, desc in daily_templates:
        tx_dt = today - timedelta(days=days_ago)
        raw_entries.append((tx_dt, Decimal(amt_str), direction, desc))

    # Sort chronologically so anomaly history builds naturally
    raw_entries.sort(key=lambda r: r[0])

    occ_counter: dict[tuple[date, str, str, str], int] = {}
    inserted = 0
    alerts_created = 0

    for tx_dt, amt, direction, desc in raw_entries:
        clean_merchant, rail = normalize_merchant(desc)
        key = (tx_dt, f"{amt:.2f}", direction, clean_merchant)
        idx = occ_counter.get(key, 0)
        occ_counter[key] = idx + 1
        d_hash = compute_dedup_hash(user_id, tx_dt, amt, direction, clean_merchant, idx)

        cat_res = categorize_transaction(
            db=db,
            user_id=user_id,
            tx_date=tx_dt,
            amount=amt,
            direction=direction,
            clean_merchant=clean_merchant,
            raw_description=desc,
            increment_rule_hit=True,
        )

        tx = Transaction(
            user_id=user_id,
            tx_date=tx_dt,
            amount=amt,
            direction=direction,
            raw_description=desc,
            clean_merchant=clean_merchant,
            payment_rail=rail,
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
        db.flush()
        inserted += 1

        new_alerts = evaluate_transaction_anomalies(db, tx)
        alerts_created += len(new_alerts)

    batch.rows_total = inserted
    batch.rows_inserted = inserted
    batch.rows_deduped = 0
    db.commit()

    # Train initial ML model on the seeded confirmed transactions
    retrain_user_model(db, user_id)

    return {
        "transactions_inserted": inserted,
        "budgets_created": budgets_created,
        "rules_created": rules_created,
        "alerts_created": alerts_created,
        "active_month": today.strftime("%Y-%m"),
    }
