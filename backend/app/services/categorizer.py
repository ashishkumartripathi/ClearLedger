import math
import re
from collections import Counter
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import LinearSVC
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import CategorizationRule, Category, Transaction


@dataclass
class CategorizationResult:
    category_id: int
    category_slug: str
    category_name: str
    category_source: str
    confidence: float
    applied_rule_id: Optional[int]
    explanation: str
    needs_review: bool


# Tier 2: Transparent Heuristic Rules (rule_id, category_slug, keywords, directions)
HEURISTIC_RULES: list[tuple[str, str, tuple[str, ...], tuple[str, ...]]] = [
    ("H-INC-01", "income", ("salary", "payroll", "stipend", "bonus", "dividend", "interest credit", "neft cr"), ("credit",)),
    ("H-INC-02", "income", ("refund", "cashback", "reimbursement"), ("credit",)),
    ("H-FOOD-01", "food_dining", ("swiggy", "zomato", "starbucks", "blue tokai", "third wave", "mcdonald", "kfc", "domino", "pizza", "cafe", "coffee", "restaurant", "dining", "bakery", "biryani", "chaayos"), ("debit",)),
    ("H-GROC-01", "groceries", ("bigbasket", "blinkit", "zepto", "instamart", "dmart", "reliance fresh", "more supermarket", "nature's basket", "grocery", "supermarket", "whole foods", "trader joe", "milk", "vegetables"), ("debit",)),
    ("H-TRANS-01", "transport", ("uber", "ola", "rapido", "metro", "irctc", "indigo", "vistara", "air india", "fuel", "petrol", "diesel", "hpcl", "bpcl", "iocl", "shell", "fastag", "parking", "cab", "flight", "lyft"), ("debit",)),
    ("H-UTIL-01", "utilities", ("airtel", "jio", "vi ", "vodafone", "act fibernet", "bescom", "tata power", "adani electricity", "electricity", "water bill", "gas bill", "broadband", "internet", "recharge", "postpaid", "mobile bill"), ("debit",)),
    ("H-SUBS-01", "subscriptions", ("netflix", "spotify", "amazon prime", "youtube premium", "hotstar", "disney", "apple.com/bill", "icloud", "google one", "chatgpt", "openai", "github", "notion", "adobe", "gym", "cult.fit"), ("debit",)),
    ("H-HLTH-01", "health", ("apollo", "pharmeasy", "1mg", "tata 1mg", "medplus", "netmeds", "pharmacy", "hospital", "clinic", "diagnostic", "lab", "doctor", "dental", "medical"), ("debit",)),
    ("H-HOUS-01", "housing", ("rent", "nobroker", "mygate", "maintenance", "society", "landlord", "deposit", "lease", "mortgage"), ("debit",)),
    ("H-EDUC-01", "education", ("udemy", "coursera", "edx", "tuition", "school", "college", "university", "books", "kindle", "oreilly", "exam fee"), ("debit",)),
    ("H-SHOP-01", "shopping", ("amazon", "amzn", "amzn mktp", "flipkart", "myntra", "ajio", "nykaa", "zara", "h&m", "uniqlo", "ikea", "decathlon", "croma", "apple store"), ("debit",)),
]


def _get_category_maps(db: Session, user_id: int) -> tuple[dict[int, Category], dict[str, Category]]:
    cats = (
        db.query(Category)
        .filter((Category.user_id.is_(None)) | (Category.user_id == user_id))
        .all()
    )
    by_id = {c.id: c for c in cats}
    by_slug = {c.slug: c for c in cats}
    return by_id, by_slug


def _match_user_rule(
    rule: CategorizationRule,
    clean_merchant: str,
    raw_description: str,
    amount: Decimal,
) -> bool:
    if rule.min_amount is not None and amount < rule.min_amount:
        return False
    if rule.max_amount is not None and amount > rule.max_amount:
        return False

    target_text = clean_merchant if rule.match_field == "clean_merchant" else raw_description
    text_low = target_text.lower()
    pat_low = rule.pattern.lower()

    if rule.match_type == "exact":
        return text_low.strip() == pat_low.strip()
    if rule.match_type == "contains":
        return pat_low in text_low
    if rule.match_type == "regex":
        try:
            return re.search(rule.pattern, target_text, re.IGNORECASE) is not None
        except re.error:
            return False
    return False


def _match_heuristic(
    clean_merchant: str,
    raw_description: str,
    direction: str,
) -> Optional[tuple[str, str, str]]:
    haystack = f"{clean_merchant} {raw_description}".lower()
    for rule_id, slug, keywords, allowed_dirs in HEURISTIC_RULES:
        if direction not in allowed_dirs:
            continue
        for kw in keywords:
            if kw in haystack:
                return rule_id, slug, kw
    return None


def _artifact_path(user_id: int) -> Path:
    settings.artifacts_dir.mkdir(parents=True, exist_ok=True)
    return settings.artifacts_dir / f"categorizer_user_{user_id}.joblib"


def _build_feature_df(rows: list[dict]) -> pd.DataFrame:
    records = []
    for r in rows:
        tx_dt: date = r["tx_date"]
        amt = float(r["amount"])
        records.append(
            {
                "text": f"{r['clean_merchant']} {r['raw_description']}".strip(),
                "log_amount": math.log1p(max(amt, 0.0)),
                "is_weekend": 1.0 if tx_dt.weekday() >= 5 else 0.0,
                "day_of_month": float(tx_dt.day),
            }
        )
    return pd.DataFrame(records)


def load_user_model(user_id: int) -> Optional[Pipeline]:
    path = _artifact_path(user_id)
    if path.exists():
        try:
            return joblib.load(path)
        except Exception:
            return None
    return None


def retrain_user_model(db: Session, user_id: int) -> dict:
    """Retrain the user's calibrated ML categorizer from confirmed transactions."""
    by_id, by_slug = _get_category_maps(db, user_id)
    uncat = by_slug.get("uncategorized")
    uncat_id = uncat.id if uncat else -1

    txs = (
        db.query(Transaction)
        .filter(
            Transaction.user_id == user_id,
            Transaction.needs_review.is_(False),
            Transaction.category_id != uncat_id,
        )
        .all()
    )

    if len(txs) < 4:
        return {
            "status": "skipped_insufficient_data",
            "samples_used": len(txs),
            "classes_count": len({t.category_id for t in txs}),
            "model_type": "none",
            "artifact_path": None,
        }

    counts = Counter(t.category_id for t in txs)
    # Filter out single-sample classes if there are >=2 classes with >=2 samples,
    # or keep all if needed; sklearn requires >=2 classes.
    if len(counts) < 2:
        return {
            "status": "skipped_single_class",
            "samples_used": len(txs),
            "classes_count": len(counts),
            "model_type": "none",
            "artifact_path": None,
        }

    X_df = _build_feature_df(
        [
            {
                "tx_date": t.tx_date,
                "amount": t.amount,
                "clean_merchant": t.clean_merchant,
                "raw_description": t.raw_description,
            }
            for t in txs
        ]
    )
    y = np.array([t.category_id for t in txs])

    min_class_count = min(counts.values())
    if min_class_count >= 3:
        clf = CalibratedClassifierCV(
            LinearSVC(class_weight="balanced", dual="auto", random_state=42),
            cv=3,
        )
        model_type = "CalibratedClassifierCV(LinearSVC)"
    else:
        clf = LogisticRegression(
            class_weight="balanced",
            max_iter=1000,
            random_state=42,
        )
        model_type = "LogisticRegression(fallback)"

    preprocessor = ColumnTransformer(
        transformers=[
            ("word_tfidf", TfidfVectorizer(ngram_range=(1, 2), min_df=1, max_features=3000), "text"),
            ("char_tfidf", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=1, max_features=3000), "text"),
            ("num", StandardScaler(), ["log_amount", "is_weekend", "day_of_month"]),
        ]
    )

    pipeline = Pipeline([("features", preprocessor), ("classifier", clf)])
    pipeline.fit(X_df, y)

    path = _artifact_path(user_id)
    joblib.dump(pipeline, path)

    return {
        "status": "trained",
        "samples_used": len(txs),
        "classes_count": len(counts),
        "model_type": model_type,
        "artifact_path": str(path),
    }


def categorize_transaction(
    db: Session,
    user_id: int,
    tx_date: date,
    amount: Decimal,
    direction: str,
    clean_merchant: str,
    raw_description: str,
    increment_rule_hit: bool = True,
    ml_model: Optional[Pipeline] = None,
) -> CategorizationResult:
    """Run strict 3-tier glass-box categorization: User Rules -> Heuristics -> Calibrated ML."""
    by_id, by_slug = _get_category_maps(db, user_id)
    uncat = by_slug["uncategorized"]

    # Tier 1: User Rules
    rules = (
        db.query(CategorizationRule)
        .filter(CategorizationRule.user_id == user_id, CategorizationRule.is_active.is_(True))
        .order_by(CategorizationRule.priority.asc(), CategorizationRule.id.asc())
        .all()
    )
    for rule in rules:
        if _match_user_rule(rule, clean_merchant, raw_description, amount):
            cat = by_id.get(rule.target_category_id, uncat)
            if increment_rule_hit:
                rule.hit_count += 1
            return CategorizationResult(
                category_id=cat.id,
                category_slug=cat.slug,
                category_name=cat.name,
                category_source="user_rule",
                confidence=1.0,
                applied_rule_id=rule.id,
                explanation=f"Matched user rule #{rule.id} ({rule.match_type} '{rule.pattern}' on {rule.match_field})",
                needs_review=False,
            )

    # Tier 2: Transparent Heuristic Rules
    heur = _match_heuristic(clean_merchant, raw_description, direction)
    if heur is not None:
        h_id, slug, kw = heur
        cat = by_slug.get(slug, uncat)
        return CategorizationResult(
            category_id=cat.id,
            category_slug=cat.slug,
            category_name=cat.name,
            category_source="heuristic_rule",
            confidence=0.92,
            applied_rule_id=None,
            explanation=f"Matched heuristic rule {h_id} (keyword '{kw}')",
            needs_review=False,
        )

    # Tier 3: Calibrated ML Model
    model = ml_model if ml_model is not None else load_user_model(user_id)
    if model is not None:
        X_df = _build_feature_df(
            [
                {
                    "tx_date": tx_date,
                    "amount": amount,
                    "clean_merchant": clean_merchant,
                    "raw_description": raw_description,
                }
            ]
        )
        probs = model.predict_proba(X_df)[0]
        best_idx = int(np.argmax(probs))
        confidence = float(probs[best_idx])
        pred_cat_id = int(model.classes_[best_idx])
        pred_cat = by_id.get(pred_cat_id, uncat)

        if confidence < settings.confidence_threshold:
            return CategorizationResult(
                category_id=uncat.id,
                category_slug=uncat.slug,
                category_name=uncat.name,
                category_source="uncategorized",
                confidence=round(confidence, 4),
                applied_rule_id=None,
                explanation=(
                    f"Low ML confidence ({confidence:.0%} < {settings.confidence_threshold:.0%}); "
                    f"closest guess: {pred_cat.name}"
                ),
                needs_review=True,
            )

        return CategorizationResult(
            category_id=pred_cat.id,
            category_slug=pred_cat.slug,
            category_name=pred_cat.name,
            category_source="ml_model",
            confidence=round(confidence, 4),
            applied_rule_id=None,
            explanation=f"ML model predicted '{pred_cat.name}' with {confidence:.0%} confidence",
            needs_review=False,
        )

    return CategorizationResult(
        category_id=uncat.id,
        category_slug=uncat.slug,
        category_name=uncat.name,
        category_source="uncategorized",
        confidence=0.0,
        applied_rule_id=None,
        explanation="No matching user rule, heuristic, or trained ML model; marked for review",
        needs_review=True,
    )


def get_ml_status(db: Session, user_id: int) -> dict:
    """Return current ML model training status and confirmed sample/class counts."""
    from datetime import datetime, timezone

    _, by_slug = _get_category_maps(db, user_id)
    uncat = by_slug.get("uncategorized")
    uncat_id = uncat.id if uncat else -1

    txs = (
        db.query(Transaction.category_id)
        .filter(
            Transaction.user_id == user_id,
            Transaction.needs_review.is_(False),
            Transaction.category_id != uncat_id,
        )
        .all()
    )
    classes = {row[0] for row in txs}
    path = _artifact_path(user_id)
    trained = path.exists()
    last_trained_at = None
    if trained:
        mtime = path.stat().st_mtime
        last_trained_at = datetime.fromtimestamp(mtime, tz=timezone.utc).isoformat()

    return {
        "trained": trained,
        "samples": len(txs),
        "classes": len(classes),
        "last_trained_at": last_trained_at,
    }


def reapply_user_rules(db: Session, user_id: int, scope: str = "uncategorized") -> int:
    """Re-evaluate active Tier-1 user rules against existing transactions."""
    by_id, by_slug = _get_category_maps(db, user_id)
    uncat = by_slug.get("uncategorized")
    uncat_id = uncat.id if uncat else -1

    rules = (
        db.query(CategorizationRule)
        .filter(CategorizationRule.user_id == user_id, CategorizationRule.is_active.is_(True))
        .order_by(CategorizationRule.priority.asc(), CategorizationRule.id.asc())
        .all()
    )
    if not rules:
        return 0

    query = db.query(Transaction).filter(Transaction.user_id == user_id)
    if scope == "uncategorized":
        query = query.filter(
            (Transaction.category_id == uncat_id) | (Transaction.needs_review.is_(True))
        )
    else:
        query = query.filter(Transaction.category_source != "user_manual")

    txs = query.all()
    updated_count = 0

    for tx in txs:
        for rule in rules:
            if _match_user_rule(rule, tx.clean_merchant, tx.raw_description, tx.amount):
                cat = by_id.get(rule.target_category_id, uncat)
                if cat is None:
                    continue
                tx.category_id = cat.id
                tx.category_source = "user_rule"
                tx.confidence = 1.0
                tx.applied_rule_id = rule.id
                tx.needs_review = False
                tx.explanation = (
                    f"Matched user rule #{rule.id} ({rule.match_type} '{rule.pattern}' on {rule.match_field})"
                )
                rule.hit_count += 1
                updated_count += 1
                break

    db.commit()
    return updated_count
