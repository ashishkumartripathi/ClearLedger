import json
import math
from datetime import timedelta
from typing import Optional

import numpy as np
from sklearn.ensemble import IsolationForest
from sqlalchemy.orm import Session

from app.core.config import DISCLAIMER_TEXT
from app.models import AnomalyAlert, Category, Transaction


def _is_recurring_monthly_bill(tx: Transaction, prior_debits: list[Transaction]) -> bool:
    """Detect ~25-35 day cadence with <= 5% amount variance for the same merchant."""
    same_merchant = sorted(
        [p for p in prior_debits if p.clean_merchant == tx.clean_merchant and p.tx_date < tx.tx_date],
        key=lambda p: p.tx_date,
    )
    if len(same_merchant) < 2:
        return False

    # Check intervals including current tx
    dates = [p.tx_date for p in same_merchant] + [tx.tx_date]
    intervals = [(dates[i] - dates[i - 1]).days for i in range(1, len(dates))]
    monthly_intervals = [d for d in intervals if 25 <= d <= 35]
    if not monthly_intervals:
        return False

    amounts = [float(p.amount) for p in same_merchant]
    med_amt = float(np.median(amounts))
    if med_amt <= 0:
        return False

    cur_amt = float(tx.amount)
    variance_pct = abs(cur_amt - med_amt) / med_amt
    return variance_pct <= 0.05


def evaluate_transaction_anomalies(db: Session, tx: Transaction) -> list[AnomalyAlert]:
    """Evaluate a newly inserted debit transaction strictly against the user's own history."""
    if tx.direction != "debit":
        return []

    prior_debits = (
        db.query(Transaction)
        .filter(
            Transaction.user_id == tx.user_id,
            Transaction.direction == "debit",
            Transaction.id != tx.id,
            Transaction.tx_date <= tx.tx_date,
        )
        .all()
    )
    if not prior_debits:
        return []

    created_alerts: list[AnomalyAlert] = []
    tx_amt = float(tx.amount)
    cat = db.get(Category, tx.category_id)
    cat_name = cat.name if cat else "this category"

    # 1. Duplicate Charge within 24 hours (same clean_merchant + exact amount)
    window_start = tx.tx_date - timedelta(days=1)
    dup_matches = [
        p
        for p in prior_debits
        if p.clean_merchant == tx.clean_merchant
        and p.amount == tx.amount
        and window_start <= p.tx_date <= tx.tx_date
    ]
    if dup_matches:
        reasons = [
            f"Same merchant '{tx.clean_merchant}' and exact amount ₹{tx_amt:,.2f} appeared within 24 hours."
        ]
        alert = AnomalyAlert(
            user_id=tx.user_id,
            transaction_id=tx.id,
            alert_type="duplicate_charge",
            severity="notable",
            baseline_metric=tx_amt,
            reasons_json=json.dumps(reasons),
            message=(
                f"Possible duplicate charge: '{tx.clean_merchant}' for ₹{tx_amt:,.2f} "
                f"matches an identical transaction on {dup_matches[0].tx_date.isoformat()}. "
                f"{DISCLAIMER_TEXT}"
            ),
            status="unread",
        )
        db.add(alert)
        created_alerts.append(alert)

    # Suppress statistical spend-spike alerts for recurring monthly bills
    if _is_recurring_monthly_bill(tx, prior_debits):
        return created_alerts

    # 2. Category-Normalized Modified Z-Score (MAD)
    cat_priors = [p for p in prior_debits if p.category_id == tx.category_id]
    mad_flagged = False
    cat_median: Optional[float] = None

    if len(cat_priors) >= 5:
        cat_amounts = np.array([float(p.amount) for p in cat_priors], dtype=float)
        cat_median = float(np.median(cat_amounts))
        mad = float(np.median(np.abs(cat_amounts - cat_median)))
        ratio = (tx_amt / cat_median) if cat_median > 0 else 0.0

        if mad == 0.0:
            if cat_median > 0 and ratio >= 2.5:
                mad_flagged = True
                reasons = [
                    f"Amount is {ratio:.1f}x your historical {cat_name} median (₹{cat_median:,.2f}).",
                    "Prior transactions in this category had identical amounts (zero MAD).",
                ]
        else:
            mod_z = 0.6745 * (tx_amt - cat_median) / mad
            if mod_z >= 3.5 and ratio >= 2.0:
                mad_flagged = True
                reasons = [
                    f"Amount is {ratio:.1f}x your historical {cat_name} median (₹{cat_median:,.2f}).",
                    f"Modified Z-score is {mod_z:.2f} (threshold >= 3.5).",
                ]

        if mad_flagged:
            alert = AnomalyAlert(
                user_id=tx.user_id,
                transaction_id=tx.id,
                alert_type="high_amount_mad",
                severity="notable",
                baseline_metric=round(cat_median, 2),
                reasons_json=json.dumps(reasons),
                message=(
                    f"Notable amount in {cat_name}: ₹{tx_amt:,.2f} at '{tx.clean_merchant}' "
                    f"compared to your historical median of ₹{cat_median:,.2f}. "
                    f"{DISCLAIMER_TEXT}"
                ),
                status="unread",
            )
            db.add(alert)
            created_alerts.append(alert)

    # 3. Multivariate IsolationForest (>= 20 prior debits, only if MAD didn't already flag)
    if not mad_flagged and len(prior_debits) >= 20:
        # Precompute category medians from prior debits
        by_cat: dict[int, list[float]] = {}
        for p in prior_debits:
            by_cat.setdefault(p.category_id, []).append(float(p.amount))
        cat_medians = {cid: float(np.median(vals)) for cid, vals in by_cat.items()}

        sorted_priors = sorted(prior_debits, key=lambda p: p.tx_date)
        seen_merchants: set[str] = set()
        X_train = []

        for idx, p in enumerate(sorted_priors):
            p_amt = float(p.amount)
            med = cat_medians.get(p.category_id, p_amt)
            ratio = (p_amt / med) if med > 0 else 1.0
            w_start = p.tx_date - timedelta(days=6)
            rolling_7d = sum(
                1
                for q in sorted_priors[: idx + 1]
                if q.category_id == p.category_id and w_start <= q.tx_date <= p.tx_date
            )
            is_new = 0.0 if p.clean_merchant in seen_merchants else 1.0
            seen_merchants.add(p.clean_merchant)
            X_train.append([math.log1p(p_amt), ratio, float(rolling_7d), is_new])

        cur_med = cat_medians.get(tx.category_id, tx_amt)
        cur_ratio = (tx_amt / cur_med) if cur_med > 0 else 1.0
        w_start = tx.tx_date - timedelta(days=6)
        cur_rolling_7d = 1 + sum(
            1
            for q in prior_debits
            if q.category_id == tx.category_id and w_start <= q.tx_date <= tx.tx_date
        )
        cur_is_new = 0.0 if tx.clean_merchant in seen_merchants else 1.0

        reasons: list[str] = []
        if cur_rolling_7d >= 4:
            reasons.append(f"Category activity burst: {cur_rolling_7d} transactions in {cat_name} within 7 days.")
        if cur_is_new == 1.0:
            reasons.append(f"First-time merchant '{tx.clean_merchant}' in your transaction history.")
        if cur_ratio >= 1.8 and cur_med > 0:
            reasons.append(f"Amount is {cur_ratio:.1f}x your {cat_name} median (₹{cur_med:,.2f}).")

        if reasons:
            iso = IsolationForest(contamination=0.05, random_state=42)
            iso.fit(np.array(X_train, dtype=float))
            pred = int(
                iso.predict(
                    np.array([[math.log1p(tx_amt), cur_ratio, float(cur_rolling_7d), cur_is_new]], dtype=float)
                )[0]
            )
            if pred == -1:
                alert = AnomalyAlert(
                    user_id=tx.user_id,
                    transaction_id=tx.id,
                    alert_type="multivariate_outlier",
                    severity="info",
                    baseline_metric=round(cur_med, 2),
                    reasons_json=json.dumps(reasons),
                    message=(
                        f"Unusual pattern in {cat_name} at '{tx.clean_merchant}' (₹{tx_amt:,.2f}): "
                        f"{' '.join(reasons)} {DISCLAIMER_TEXT}"
                    ),
                    status="unread",
                )
                db.add(alert)
                created_alerts.append(alert)

    return created_alerts
