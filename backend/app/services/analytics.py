import calendar
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from typing import Optional

import numpy as np
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import AnomalyAlert, Budget, Category, Transaction, User


def parse_month_str(month_str: Optional[str]) -> tuple[str, int, int]:
    if not month_str:
        today = date.today()
        return today.strftime("%Y-%m"), today.year, today.month
    parts = month_str.strip().split("-")
    if len(parts) != 2:
        raise ValueError("month must be in YYYY-MM format")
    year, month = int(parts[0]), int(parts[1])
    if not (1 <= month <= 12):
        raise ValueError("month must be between 01 and 12")
    return f"{year:04d}-{month:02d}", year, month


def month_bounds(year: int, month: int) -> tuple[date, date, int]:
    days_in_month = calendar.monthrange(year, month)[1]
    start = date(year, month, 1)
    end = date(year, month, days_in_month)
    return start, end, days_in_month


def get_analytics_summary(db: Session, user_id: int, month_str: Optional[str] = None) -> dict:
    norm_month, year, month = parse_month_str(month_str)
    start, end, days_in_month = month_bounds(year, month)

    user = db.get(User, user_id)
    currency = user.currency if user else "INR"

    txs = (
        db.query(Transaction)
        .filter(
            Transaction.user_id == user_id,
            Transaction.tx_date >= start,
            Transaction.tx_date <= end,
        )
        .all()
    )

    total_spent = Decimal("0.00")
    total_income = Decimal("0.00")
    spent_by_cat: dict[int, Decimal] = defaultdict(lambda: Decimal("0.00"))
    count_by_cat: dict[int, int] = defaultdict(int)

    for tx in txs:
        amt = Decimal(str(tx.amount)).quantize(Decimal("0.01"))
        if tx.direction == "debit":
            total_spent += amt
            spent_by_cat[tx.category_id] += amt
            count_by_cat[tx.category_id] += 1
        else:
            total_income += amt

    net_cashflow = (total_income - total_spent).quantize(Decimal("0.01"))

    budgets = db.query(Budget).filter(Budget.user_id == user_id).all()
    budget_by_cat = {b.category_id: b for b in budgets}
    total_budget = sum((Decimal(str(b.monthly_limit)) for b in budgets), Decimal("0.00")).quantize(
        Decimal("0.01")
    )

    today = date.today()
    cur_ym = today.strftime("%Y-%m")
    if norm_month == cur_ym:
        elapsed_pct = round(today.day / days_in_month, 4)
        days_remaining = max(days_in_month - today.day + 1, 1)
    elif norm_month < cur_ym:
        elapsed_pct = 1.0
        days_remaining = 0
    else:
        elapsed_pct = 0.0
        days_remaining = days_in_month

    if total_budget > Decimal("0.00"):
        remaining = max(Decimal("0.00"), total_budget - total_spent)
        divisor = Decimal(max(days_remaining, 1))
        safe_to_spend_today = (remaining / divisor).quantize(Decimal("0.01"))
    else:
        safe_to_spend_today = Decimal("0.00")

    categories = (
        db.query(Category)
        .filter((Category.user_id.is_(None)) | (Category.user_id == user_id))
        .all()
    )

    cat_statuses = []
    for cat in categories:
        if cat.slug == "income":
            continue
        spent = spent_by_cat.get(cat.id, Decimal("0.00")).quantize(Decimal("0.01"))
        b = budget_by_cat.get(cat.id)
        limit_amt = Decimal(str(b.monthly_limit)).quantize(Decimal("0.01")) if b else Decimal("0.00")

        if b and limit_amt > Decimal("0.00"):
            pct_used = float(spent / limit_amt)
            if pct_used >= 1.0 or pct_used >= b.alert_pct:
                status = "over_budget"
            elif pct_used >= b.warn_pct:
                status = "warning"
            else:
                status = "on_pace"
        else:
            pct_used = 0.0
            status = "unbudgeted"

        if spent > Decimal("0.00") or limit_amt > Decimal("0.00"):
            cat_statuses.append(
                {
                    "category_id": cat.id,
                    "slug": cat.slug,
                    "name": cat.name,
                    "group_type": cat.group_type,
                    "color_hex": cat.color_hex,
                    "spent": spent,
                    "monthly_limit": limit_amt,
                    "pct_used": round(pct_used, 4),
                    "status": status,
                    "tx_count": count_by_cat.get(cat.id, 0),
                }
            )

    cat_statuses.sort(key=lambda c: c["spent"], reverse=True)

    needs_review_month_count = sum(1 for tx in txs if tx.needs_review)
    needs_review_total_count = (
        db.query(func.count(Transaction.id))
        .filter(Transaction.user_id == user_id, Transaction.needs_review.is_(True))
        .scalar()
        or 0
    )
    unread_alerts_count = (
        db.query(func.count(AnomalyAlert.id))
        .filter(AnomalyAlert.user_id == user_id, AnomalyAlert.status == "unread")
        .scalar()
        or 0
    )

    return {
        "month": norm_month,
        "currency": currency,
        "total_spent": total_spent.quantize(Decimal("0.01")),
        "total_income": total_income.quantize(Decimal("0.01")),
        "net_cashflow": net_cashflow,
        "total_budget": total_budget,
        "safe_to_spend_today": safe_to_spend_today,
        "month_elapsed_pct": elapsed_pct,
        "days_in_month": days_in_month,
        "days_remaining": days_remaining,
        "needs_review_count": int(needs_review_total_count),
        "needs_review_month_count": int(needs_review_month_count),
        "needs_review_total_count": int(needs_review_total_count),
        "unread_alerts_count": int(unread_alerts_count),
        "categories": cat_statuses,
    }


def _subtract_months(year: int, month: int, delta: int) -> tuple[int, int]:
    total = year * 12 + (month - 1) - delta
    return total // 12, (total % 12) + 1


def get_analytics_trends(db: Session, user_id: int, months_count: int = 6) -> dict:
    today = date.today()
    month_list: list[tuple[str, date, date]] = []
    for i in range(months_count - 1, -1, -1):
        y, m = _subtract_months(today.year, today.month, i)
        start, end, _ = month_bounds(y, m)
        month_list.append((f"{y:04d}-{m:02d}", start, end))

    earliest = month_list[0][1]
    latest = month_list[-1][2]

    txs = (
        db.query(Transaction)
        .filter(
            Transaction.user_id == user_id,
            Transaction.tx_date >= earliest,
            Transaction.tx_date <= latest,
        )
        .all()
    )
    cats = {
        c.id: c
        for c in db.query(Category)
        .filter((Category.user_id.is_(None)) | (Category.user_id == user_id))
        .all()
    }

    by_month_spent: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    by_month_income: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    by_month_cat: dict[str, dict[str, Decimal]] = defaultdict(lambda: defaultdict(lambda: Decimal("0.00")))
    cat_totals: dict[int, Decimal] = defaultdict(lambda: Decimal("0.00"))

    for tx in txs:
        ym = tx.tx_date.strftime("%Y-%m")
        amt = Decimal(str(tx.amount)).quantize(Decimal("0.01"))
        if tx.direction == "debit":
            by_month_spent[ym] += amt
            cat = cats.get(tx.category_id)
            slug = cat.slug if cat else "uncategorized"
            by_month_cat[ym][slug] += amt
            cat_totals[tx.category_id] += amt
        else:
            by_month_income[ym] += amt

    top_cat_ids = [cid for cid, _ in sorted(cat_totals.items(), key=lambda x: x[1], reverse=True)[:5]]
    top_categories = [cats[cid] for cid in top_cat_ids if cid in cats]

    points = []
    for ym, _, _ in month_list:
        points.append(
            {
                "month": ym,
                "total_spent": by_month_spent[ym].quantize(Decimal("0.01")),
                "total_income": by_month_income[ym].quantize(Decimal("0.01")),
                "by_category": {
                    slug: float(val.quantize(Decimal("0.01")))
                    for slug, val in by_month_cat[ym].items()
                },
            }
        )

    return {"months": points, "top_categories": top_categories}


def get_analytics_heatmap(db: Session, user_id: int, month_str: Optional[str] = None) -> dict:
    norm_month, year, month = parse_month_str(month_str)
    start, end, days_in_month = month_bounds(year, month)

    txs = (
        db.query(Transaction)
        .filter(
            Transaction.user_id == user_id,
            Transaction.direction == "debit",
            Transaction.tx_date >= start,
            Transaction.tx_date <= end,
        )
        .all()
    )

    daily_amt: dict[date, Decimal] = defaultdict(lambda: Decimal("0.00"))
    daily_cnt: dict[date, int] = defaultdict(int)
    for tx in txs:
        daily_amt[tx.tx_date] += Decimal(str(tx.amount)).quantize(Decimal("0.01"))
        daily_cnt[tx.tx_date] += 1

    max_spend = max(daily_amt.values(), default=Decimal("0.00")).quantize(Decimal("0.01"))

    days = []
    for d in range(1, days_in_month + 1):
        cur_dt = date(year, month, d)
        amt = daily_amt[cur_dt].quantize(Decimal("0.01"))
        cnt = daily_cnt[cur_dt]
        if amt <= Decimal("0.00") or max_spend <= Decimal("0.00"):
            intensity = 0
        else:
            ratio = float(amt / max_spend)
            if ratio >= 0.75:
                intensity = 4
            elif ratio >= 0.50:
                intensity = 3
            elif ratio >= 0.25:
                intensity = 2
            else:
                intensity = 1
        days.append(
            {
                "date": cur_dt,
                "day": d,
                "amount": amt,
                "tx_count": cnt,
                "intensity": intensity,
            }
        )

    return {
        "month": norm_month,
        "max_daily_spend": max_spend,
        "days": days,
    }


def get_recurring_bills(db: Session, user_id: int) -> dict:
    """Detect recurring monthly bills/subscriptions (~25-35 day cadence, <= 5% variance)."""
    txs = (
        db.query(Transaction)
        .filter(Transaction.user_id == user_id, Transaction.direction == "debit")
        .order_by(Transaction.tx_date.asc())
        .all()
    )
    cats = {
        c.id: c
        for c in db.query(Category)
        .filter((Category.user_id.is_(None)) | (Category.user_id == user_id))
        .all()
    }

    by_merchant: dict[str, list[Transaction]] = defaultdict(list)
    for tx in txs:
        by_merchant[tx.clean_merchant].append(tx)

    items = []
    total_commitment = Decimal("0.00")

    for merchant, group in by_merchant.items():
        if len(group) < 2:
            continue
        # Deduplicate same-day identical charges before cadence check
        unique_dates = sorted({t.tx_date for t in group})
        if len(unique_dates) < 2:
            continue

        intervals = [(unique_dates[i] - unique_dates[i - 1]).days for i in range(1, len(unique_dates))]
        monthly_intervals = [d for d in intervals if 25 <= d <= 35]
        if not monthly_intervals:
            continue

        cadence_days = int(round(float(np.median(monthly_intervals))))
        amounts = [float(t.amount) for t in group]
        avg_amt = float(np.mean(amounts))
        if avg_amt <= 0:
            continue

        max_var = max(abs(a - avg_amt) / avg_amt for a in amounts)
        if max_var > 0.05:
            continue

        latest_tx = group[-1]
        cat = cats.get(latest_tx.category_id)
        avg_dec = Decimal(str(round(avg_amt, 2))).quantize(Decimal("0.01"))
        total_commitment += avg_dec
        items.append(
            {
                "merchant": merchant,
                "category_name": cat.name if cat else "Uncategorized",
                "avg_amount": avg_dec,
                "cadence_days": cadence_days,
                "next_expected_date": unique_dates[-1] + timedelta(days=cadence_days),
                "occurrences": len(unique_dates),
            }
        )

    items.sort(key=lambda x: x["avg_amount"], reverse=True)
    return {
        "items": items,
        "monthly_commitment_total": total_commitment.quantize(Decimal("0.01")),
    }
