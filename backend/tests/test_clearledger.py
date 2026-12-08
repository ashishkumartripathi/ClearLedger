import io
import os
import sys
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

import openpyxl
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

# Ensure backend/ is on sys.path
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import DISCLAIMER_TEXT, settings
from app.core.database import Base, get_db, seed_defaults
from app.main import app
from app.models import AnomalyAlert, Category, Transaction
from app.services.categorizer import categorize_transaction, retrain_user_model


@pytest.fixture()
def client(tmp_path):
    db_path = tmp_path / "test_clearledger.db"
    test_engine = create_engine(
        f"sqlite:///{db_path.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(test_engine, "connect")
    def _set_pragma(dbapi_conn, _):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine, future=True)
    Base.metadata.create_all(bind=test_engine)
    with TestingSessionLocal() as db:
        seed_defaults(db)

    old_artifacts = settings.artifacts_dir
    settings.artifacts_dir = tmp_path / "artifacts"
    settings.artifacts_dir.mkdir(parents=True, exist_ok=True)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        c.testing_session_local = TestingSessionLocal  # type: ignore[attr-defined]
        yield c

    app.dependency_overrides.clear()
    settings.artifacts_dir = old_artifacts
    test_engine.dispose()


def _get_cat_map(client: TestClient) -> dict[str, int]:
    resp = client.get("/api/v1/categories")
    assert resp.status_code == 200
    return {c["slug"]: c["id"] for c in resp.json()}


def test_health_check(client: TestClient):
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_messy_csv_signed_and_split_dedup_and_undo(client: TestClient):
    # 1. Signed amount CSV with currency symbols, commas, parenthesized negatives, and two identical same-day purchases
    csv_signed = (
        "Transaction Date,Narration,Amount\n"
        '10/11/2026,"UPI/P2M/394812/SWIGGY*BLR/pay","(₹1,250.50)"\n'
        '10/11/2026,"POS 4111XXXX1234 BLUE TOKAI COFFEE BLR","-380.00"\n'
        '10/11/2026,"POS 4111XXXX1234 BLUE TOKAI COFFEE BLR","-380.00"\n'
        '11/11/2026,"NEFT CR-HDFC0001-ACME CORP SALARY","95,000.00"\n'
    ).encode("utf-8")

    r1 = client.post(
        "/api/v1/ingest/csv",
        files={"file": ("nov_part1.csv", csv_signed, "text/csv")},
        data={"mode": "commit"},
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["rows_total"] == 4
    assert d1["rows_inserted"] == 4
    assert d1["rows_deduped"] == 0
    batch1_id = d1["batch"]["id"]

    # Verify two identical same-day purchases were both preserved
    txs = client.get("/api/v1/transactions").json()
    coffee_txs = [t for t in txs if "blue tokai" in t["clean_merchant"]]
    assert len(coffee_txs) == 2
    assert coffee_txs[0]["payment_rail"] == "CARD"
    swiggy_tx = next(t for t in txs if "swiggy" in t["clean_merchant"])
    assert swiggy_tx["amount"] == 1250.5
    assert swiggy_tx["payment_rail"] == "UPI"
    assert swiggy_tx["direction"] == "debit"
    sal_tx = next(t for t in txs if t["direction"] == "credit")
    assert sal_tx["amount"] == 95000.0
    assert sal_tx["payment_rail"] == "NEFT"

    # 2. Overlapping re-upload skips all 4 existing rows, inserts only 1 new row
    csv_overlap = (
        "Transaction Date,Narration,Amount\n"
        '10/11/2026,"UPI/P2M/394812/SWIGGY*BLR/pay","(₹1,250.50)"\n'
        '10/11/2026,"POS 4111XXXX1234 BLUE TOKAI COFFEE BLR","-380.00"\n'
        '10/11/2026,"POS 4111XXXX1234 BLUE TOKAI COFFEE BLR","-380.00"\n'
        '11/11/2026,"NEFT CR-HDFC0001-ACME CORP SALARY","95,000.00"\n'
        '12/11/2026,"UPI/P2M/991021/UBER INDIA/pay","-280.00"\n'
    ).encode("utf-8")

    r2 = client.post(
        "/api/v1/ingest/csv",
        files={"file": ("nov_overlap.csv", csv_overlap, "text/csv")},
        data={"mode": "commit"},
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["rows_total"] == 5
    assert d2["rows_inserted"] == 1
    assert d2["rows_deduped"] == 4

    # 3. Split Debit / Credit CSV
    csv_split = (
        "Date,Details,Debit,Credit\n"
        '2026-11-13,"UPI/P2M/442190/BIGBASKET/pay","1,450.00",""\n'
        '2026-11-14,"CASHBACK REFUND","","150.00"\n'
    ).encode("utf-8")
    r3 = client.post(
        "/api/v1/ingest/csv",
        files={"file": ("split.csv", csv_split, "text/csv")},
        data={"mode": "commit"},
    )
    assert r3.status_code == 200
    assert r3.json()["rows_inserted"] == 2

    # 4. Undo Import cascade deletes batch1's 4 transactions and any tied alerts
    del_resp = client.delete(f"/api/v1/ingest/batches/{batch1_id}")
    assert del_resp.status_code == 200
    remaining = client.get("/api/v1/transactions").json()
    assert len(remaining) == 3  # 1 from r2 + 2 from r3


def test_categorization_precedence_and_remember_merchant(client: TestClient):
    cats = _get_cat_map(client)

    # Heuristic matches 'swiggy' -> food_dining
    r_heur = client.post("/api/v1/transactions/quick", json={"text": "350 swiggy lunch"})
    assert r_heur.status_code == 200
    tx_heur = r_heur.json()
    assert tx_heur["category_slug"] == "food_dining"
    assert tx_heur["category_source"] == "heuristic_rule"

    # Create a Tier-1 User Rule overriding 'swiggy' -> groceries when amount >= 500
    rule_resp = client.post(
        "/api/v1/rules",
        json={
            "priority": 10,
            "match_field": "clean_merchant",
            "match_type": "contains",
            "pattern": "swiggy",
            "min_amount": "500.00",
            "target_category_id": cats["groceries"],
        },
    )
    assert rule_resp.status_code == 200
    rule_id = rule_resp.json()["id"]

    r_rule = client.post("/api/v1/transactions/quick", json={"text": "650 swiggy instamart"})
    assert r_rule.status_code == 200
    tx_rule = r_rule.json()
    assert tx_rule["category_slug"] == "groceries"
    assert tx_rule["category_source"] == "user_rule"
    assert tx_rule["applied_rule_id"] == rule_id

    # Verify hit_count incremented
    rules = client.get("/api/v1/rules").json()
    assert next(r for r in rules if r["id"] == rule_id)["hit_count"] == 1

    # Unknown merchant -> needs_review=True; patch with remember_merchant=True creates Tier-1 rule
    r_unk = client.post("/api/v1/transactions/quick", json={"text": "420 kirana corner"})
    assert r_unk.status_code == 200
    tx_unk = r_unk.json()
    assert tx_unk["needs_review"] is True
    assert tx_unk["category_source"] == "uncategorized"

    patch_resp = client.patch(
        f"/api/v1/transactions/{tx_unk['id']}/category",
        json={"category_id": cats["groceries"], "remember_merchant": True},
    )
    assert patch_resp.status_code == 200
    patched = patch_resp.json()
    assert patched["needs_review"] is False
    assert patched["category_slug"] == "groceries"
    assert patched["category_source"] == "user_manual"


def test_ml_retrain_small_class_fallback_and_confidence_gating(client: TestClient):
    cats = _get_cat_map(client)
    # Insert 2 samples in food_dining and 2 samples in transport -> triggers LogisticRegression fallback (<3 per class)
    for text in ("320 swiggy", "410 zomato", "250 uber", "300 ola"):
        res = client.post("/api/v1/transactions/quick", json={"text": text})
        assert res.status_code == 200

    retrain_small = client.post("/api/v1/ml/retrain")
    assert retrain_small.status_code == 200
    d_small = retrain_small.json()
    assert d_small["status"] == "trained"
    assert d_small["model_type"] == "LogisticRegression(fallback)"

    # Add 1 more sample per class (now 3 each) -> triggers CalibratedClassifierCV(LinearSVC)
    for text in ("380 starbucks", "220 rapido"):
        assert client.post("/api/v1/transactions/quick", json={"text": text}).status_code == 200

    retrain_svc = client.post("/api/v1/ml/retrain")
    assert retrain_svc.status_code == 200
    d_svc = retrain_svc.json()
    assert d_svc["status"] == "trained"
    assert d_svc["model_type"] == "CalibratedClassifierCV(LinearSVC)"

    # Verify confidence gating (< 0.78 -> needs_review=True, uncategorized, closest guess noted)
    class _LowConfModel:
        classes_ = [cats["food_dining"], cats["transport"]]

        def predict_proba(self, _df):
            return [[0.62, 0.38]]

    with client.testing_session_local() as db:  # type: ignore[attr-defined]
        res = categorize_transaction(
            db=db,
            user_id=1,
            tx_date=date.today(),
            amount=Decimal("999.00"),
            direction="debit",
            clean_merchant="xylophone boutique",
            raw_description="POS XYLOPHONE BOUTIQUE",
            ml_model=_LowConfModel(),
        )
        assert res.needs_review is True
        assert res.category_slug == "uncategorized"
        assert res.confidence == 0.62
        assert "closest guess" in res.explanation.lower()


def test_anomaly_detection_duplicate_mad_zeromad_recurring_and_isoforest(client: TestClient):
    cats = _get_cat_map(client)
    today = date.today()

    # 1. Duplicate charge within 24h
    client.post(
        "/api/v1/transactions",
        json={
            "tx_date": (today - timedelta(days=2)).isoformat(),
            "amount": "380.00",
            "direction": "debit",
            "raw_description": "BLUE TOKAI COFFEE",
            "category_id": cats["food_dining"],
        },
    )
    client.post(
        "/api/v1/transactions",
        json={
            "tx_date": (today - timedelta(days=2)).isoformat(),
            "amount": "380.00",
            "direction": "debit",
            "raw_description": "BLUE TOKAI COFFEE",
            "category_id": cats["food_dining"],
        },
    )
    alerts = client.get("/api/v1/alerts").json()
    assert any(a["alert_type"] == "duplicate_charge" for a in alerts)
    for a in alerts:
        assert a["message"].endswith(DISCLAIMER_TEXT)

    # 2. Zero-MAD safeguard: 5 identical amounts in subscriptions (649.00), then 2500.00 (>= 2.5x)
    for i in range(5):
        client.post(
            "/api/v1/transactions",
            json={
                "tx_date": (today - timedelta(days=25 - i * 2)).isoformat(),
                "amount": "649.00",
                "direction": "debit",
                "raw_description": f"SUBSCRIPTION PASS {i}",
                "category_id": cats["subscriptions"],
            },
        )
    client.post(
        "/api/v1/transactions",
        json={
            "tx_date": (today - timedelta(days=1)).isoformat(),
            "amount": "2500.00",
            "direction": "debit",
            "raw_description": "ANNUAL CLOUD SUITE",
            "category_id": cats["subscriptions"],
        },
    )
    alerts = client.get("/api/v1/alerts").json()
    assert any(a["alert_type"] == "high_amount_mad" and "zero mad" in " ".join(a["reasons"]).lower() for a in alerts)

    # 3. Recurring monthly bill suppression (~30 day cadence, <= 5% variance)
    for d_ago in (60, 30):
        client.post(
            "/api/v1/transactions",
            json={
                "tx_date": (today - timedelta(days=d_ago)).isoformat(),
                "amount": "22000.00",
                "direction": "debit",
                "raw_description": "LANDLORD MONTHLY RENT",
                "category_id": cats["housing"],
            },
        )
    before_count = len(client.get("/api/v1/alerts").json())
    client.post(
        "/api/v1/transactions",
        json={
            "tx_date": today.isoformat(),
            "amount": "22000.00",
            "direction": "debit",
            "raw_description": "LANDLORD MONTHLY RENT",
            "category_id": cats["housing"],
        },
    )
    after_count = len(client.get("/api/v1/alerts").json())
    assert after_count == before_count  # Recurring bill suppressed!

    # 4. MAD spike with non-zero MAD (>= 5 prior txs in groceries)
    for idx, amt in enumerate(("900.00", "1100.00", "1050.00", "980.00", "1200.00")):
        client.post(
            "/api/v1/transactions",
            json={
                "tx_date": (today - timedelta(days=20 - idx * 2)).isoformat(),
                "amount": amt,
                "direction": "debit",
                "raw_description": "BIGBASKET",
                "category_id": cats["groceries"],
            },
        )
    client.post(
        "/api/v1/transactions",
        json={
            "tx_date": today.isoformat(),
            "amount": "6500.00",
            "direction": "debit",
            "raw_description": "BIGBASKET PARTY ORDER",
            "category_id": cats["groceries"],
        },
    )
    alerts = client.get("/api/v1/alerts").json()
    assert any(a["alert_type"] == "high_amount_mad" and a["tx_amount"] == 6500.0 for a in alerts)

    # 5. IsolationForest velocity burst (>= 20 prior debits already present, 4+ tx in 7 days in transport + new merchant + high amount)
    for idx in range(5):
        client.post(
            "/api/v1/transactions",
            json={
                "tx_date": (today - timedelta(days=5 - idx)).isoformat(),
                "amount": "250.00",
                "direction": "debit",
                "raw_description": f"UBER RIDE {idx}",
                "category_id": cats["transport"],
            },
        )
    client.post(
        "/api/v1/transactions",
        json={
            "tx_date": today.isoformat(),
            "amount": "1950.00",
            "direction": "debit",
            "raw_description": "BRAND NEW AIRLINES",
            "category_id": cats["transport"],
        },
    )
    alerts = client.get("/api/v1/alerts").json()
    assert any(a["alert_type"] in {"multivariate_outlier", "high_amount_mad"} for a in alerts)

    # Acknowledge an alert
    first_alert_id = alerts[0]["id"]
    ack = client.patch(f"/api/v1/alerts/{first_alert_id}", json={"status": "acknowledged"})
    assert ack.status_code == 200
    assert ack.json()["status"] == "acknowledged"


def test_analytics_budgets_and_exports(client: TestClient):
    seed = client.post("/api/v1/demo/seed")
    assert seed.status_code == 200
    seed_data = seed.json()
    assert seed_data["transactions_inserted"] >= 30
    active_month = seed_data["active_month"]

    # Summary
    summary = client.get(f"/api/v1/analytics/summary?month={active_month}").json()
    assert summary["total_spent"] > 0
    assert summary["total_income"] > 0
    assert summary["total_budget"] > 0
    assert summary["needs_review_count"] >= 1
    assert summary["unread_alerts_count"] >= 1

    # Trends & Heatmap
    trends = client.get("/api/v1/analytics/trends?months=6").json()
    assert len(trends["months"]) == 6
    heatmap = client.get(f"/api/v1/analytics/heatmap?month={active_month}").json()
    assert len(heatmap["days"]) >= 28

    # Export CSV, XLSX, PDF
    csv_r = client.get(f"/api/v1/reports/export?month={active_month}&fmt=csv")
    assert csv_r.status_code == 200
    assert "text/csv" in csv_r.headers["content-type"]

    xlsx_r = client.get(f"/api/v1/reports/export?month={active_month}&fmt=xlsx")
    assert xlsx_r.status_code == 200
    wb = openpyxl.load_workbook(io.BytesIO(xlsx_r.content))
    assert set(wb.sheetnames) == {"Summary", "Category Breakdown", "Transactions"}

    pdf_r = client.get(f"/api/v1/reports/export?month={active_month}&fmt=pdf")
    assert pdf_r.status_code == 200
    assert pdf_r.content.startswith(b"%PDF")

    # Reset
    rst = client.delete("/api/v1/demo/reset")
    assert rst.status_code == 200
    assert client.get("/api/v1/transactions").json() == []


def test_csv_preview_override_rule_reapply_recurring_and_ml_status(client: TestClient):
    cats = _get_cat_map(client)

    # 1. Merchant normalizer: IFSC & trailing punctuation + amzn heuristic
    r_amzn = client.post("/api/v1/transactions/quick", json={"text": "1200 amzn mktp electronics."})
    assert r_amzn.status_code == 200
    assert r_amzn.json()["category_slug"] == "shopping"

    # 2. CSV Preview with custom column headers + override
    custom_csv = (
        "Posted On,Memo,Paid Out\n"
        "2026-12-01,NETFLIX.COM.,649.00\n"
        "2026-12-02,NEFT HDFC0001234 MYSTERY VENDOR,850.00\n"
    ).encode("utf-8")

    prev = client.post(
        "/api/v1/ingest/csv/preview",
        files={"file": ("custom.csv", custom_csv, "text/csv")},
        data={
            "date_col": "Posted On",
            "description_col": "Memo",
            "debit_col": "Paid Out",
        },
    )
    assert prev.status_code == 200
    pd_data = prev.json()
    assert pd_data["rows_total"] == 2
    assert set(pd_data["headers"]) == {"Posted On", "Memo", "Paid Out"}
    assert len(pd_data["preview_rows"]) == 2
    assert pd_data["preview_rows"][0]["clean_merchant"] == "netflix"
    assert "hdfc0001234" not in pd_data["preview_rows"][1]["clean_merchant"]
    # Preview must NOT commit to DB
    assert len(client.get("/api/v1/transactions").json()) == 1

    # Commit the custom CSV
    comm = client.post(
        "/api/v1/ingest/csv",
        files={"file": ("custom.csv", custom_csv, "text/csv")},
        data={
            "mode": "commit",
            "date_col": "Posted On",
            "description_col": "Memo",
            "debit_col": "Paid Out",
        },
    )
    assert comm.status_code == 200
    assert comm.json()["rows_inserted"] == 2

    # 3. Rule Re-apply against uncategorized 'mystery vendor'
    client.post(
        "/api/v1/rules",
        json={
            "priority": 10,
            "match_field": "clean_merchant",
            "match_type": "contains",
            "pattern": "mystery vendor",
            "target_category_id": cats["utilities"],
        },
    )
    reapply = client.post("/api/v1/rules/reapply", json={"scope": "uncategorized"})
    assert reapply.status_code == 200
    assert reapply.json()["updated_count"] == 1

    # 4. 6-month Demo Seed + ML Status + Recurring Bills + Summary counts + ₹ in alerts
    seed = client.post("/api/v1/demo/seed")
    assert seed.status_code == 200
    active_month = seed.json()["active_month"]

    ml_stat = client.get("/api/v1/ml/status")
    assert ml_stat.status_code == 200
    assert ml_stat.json()["trained"] is True
    assert ml_stat.json()["samples"] >= 30

    trends = client.get("/api/v1/analytics/trends?months=6").json()
    assert all(m["total_spent"] > 0 for m in trends["months"])

    rec = client.get("/api/v1/analytics/recurring")
    assert rec.status_code == 200
    rec_data = rec.json()
    assert rec_data["monthly_commitment_total"] > 0
    assert len(rec_data["items"]) >= 3

    summary = client.get(f"/api/v1/analytics/summary?month={active_month}").json()
    assert "needs_review_month_count" in summary
    assert "needs_review_total_count" in summary

    alerts = client.get("/api/v1/alerts").json()
    assert len(alerts) >= 1
    assert all("₹" in a["message"] for a in alerts)


def test_api_404_not_spa_html_and_all_dashboard_endpoints(client: TestClient):
    # Unknown API route must return JSON 404, never SPA index.html
    missing = client.get("/api/v1/nonexistent")
    assert missing.status_code == 404
    assert "application/json" in missing.headers.get("content-type", "")
    assert missing.json()["detail"] in {"Not Found", "API route not found"}

    # Seed demo and verify every Dashboard mount endpoint returns 200 JSON
    seed = client.post("/api/v1/demo/seed")
    assert seed.status_code == 200
    active_month = seed.json()["active_month"]

    endpoints = [
        "/api/v1/categories",
        "/api/v1/budgets",
        f"/api/v1/analytics/summary?month={active_month}",
        "/api/v1/analytics/trends?months=6",
        f"/api/v1/analytics/heatmap?month={active_month}",
        "/api/v1/analytics/recurring",
        f"/api/v1/transactions?month={active_month}",
        "/api/v1/ingest/batches",
        "/api/v1/rules",
        "/api/v1/alerts",
        "/api/v1/ml/status",
    ]
    for ep in endpoints:
        r = client.get(ep)
        assert r.status_code == 200, f"{ep} returned {r.status_code}: {r.text}"
        assert "application/json" in r.headers.get("content-type", ""), f"{ep} returned non-JSON"
        _ = r.json()


def test_budget_chat_local_bulk_apply_and_llm_fallback(client: TestClient, monkeypatch):
    seed = client.post("/api/v1/demo/seed")
    assert seed.status_code == 200
    active_month = seed.json()["active_month"]

    # 1. 50/30/20 Budget Plan in local mode
    r_503020 = client.post(
        "/api/v1/chat/budget",
        json={"message": "Build a 50/30/20 budget", "month": active_month, "provider": "local"},
    )
    assert r_503020.status_code == 200
    d1 = r_503020.json()
    assert d1["engine_used"] == "local_planner"
    assert len(d1["proposed_budgets"]) >= 5
    assert "₹" in d1["reply"]
    assert "not financial advice" in d1["disclaimer"].lower()

    # 2. Savings Target Planner
    r_save = client.post(
        "/api/v1/chat/budget",
        json={"message": "How can I save 5000?", "month": active_month, "provider": "local"},
    )
    assert r_save.status_code == 200
    d2 = r_save.json()
    assert d2["engine_used"] == "local_planner"
    assert len(d2["proposed_budgets"]) >= 1
    assert "5,000" in d2["reply"]

    # 3. Bulk apply proposed budgets and verify reflected in analytics summary
    bulk_payload = [
        {"category_id": p["category_id"], "monthly_limit": p["suggested_limit"]}
        for p in d2["proposed_budgets"]
    ]
    r_bulk = client.post("/api/v1/budgets/bulk", json=bulk_payload)
    assert r_bulk.status_code == 200
    updated_map = {b["category_id"]: b["monthly_limit"] for b in r_bulk.json()}
    for item in bulk_payload:
        assert updated_map[item["category_id"]] == item["monthly_limit"]

    summary = client.get(f"/api/v1/analytics/summary?month={active_month}").json()
    assert summary["total_budget"] > 0

    # 4. Mocked external LLM failure -> graceful fallback to local_planner
    def _boom(*_args, **_kwargs):
        raise RuntimeError("Simulated LLM timeout")

    monkeypatch.setattr("app.services.budget_chat._call_external_llm", _boom)
    r_fb = client.post(
        "/api/v1/chat/budget",
        json={
            "message": "Check my budget pace",
            "month": active_month,
            "provider": "gemini",
            "api_key": "fake-key-for-test",
        },
    )
    assert r_fb.status_code == 200
    d_fb = r_fb.json()
    assert d_fb["engine_used"] == "local_planner"
    assert "local smart planner" in d_fb["reply"].lower()


def test_budget_chat_ps5_regression_status_and_multi_provider_ani(client: TestClient, monkeypatch):
    seed = client.post("/api/v1/demo/seed")
    assert seed.status_code == 200
    active_month = seed.json()["active_month"]

    # 1. PS5 regression: never extract '5' from 'PS5' as ₹5.00 savings target, and flag needs_ai_setup when offline
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    monkeypatch.setattr("app.services.budget_chat._check_ollama_available", lambda: None)

    r_ps5 = client.post(
        "/api/v1/chat/budget",
        json={
            "message": "I want to buy a PS5, how should I save so that it doesn't affect my normal life?",
            "month": active_month,
            "provider": "auto",
        },
    )
    assert r_ps5.status_code == 200
    d_ps5 = r_ps5.json()
    assert d_ps5["engine_used"] == "local_planner"
    assert d_ps5["needs_ai_setup"] is True
    assert "5.00" not in d_ps5["reply"]

    # 2. Chat status endpoint (offline when no keys/ollama, connected when key provided)
    st_off = client.post("/api/v1/chat/status", json={"provider": "auto"})
    assert st_off.status_code == 200
    assert st_off.json()["ai_connected"] is False
    assert st_off.json()["active_provider"] == "local_planner"

    st_on = client.post(
        "/api/v1/chat/status",
        json={"provider": "groq", "api_key": "gsk_test_key"},
    )
    assert st_on.status_code == 200
    assert st_on.json()["ai_connected"] is True
    assert st_on.json()["active_provider"] == "groq"

    # 3. Mocked multi-provider ANI routing (gemini, groq, ollama)
    captured_providers: list[str] = []

    def _fake_llm(engine: str, *_args, **_kwargs):
        captured_providers.append(engine)
        return {
            "reply": f"Mocked {engine} ANI advice for your goal.",
            "proposed_budgets": [],
            "follow_up_prompts": ["Check my 3-month trend"],
        }

    monkeypatch.setattr("app.services.budget_chat._call_external_llm", _fake_llm)
    monkeypatch.setattr("app.services.budget_chat._check_ollama_available", lambda: "llama3.2")

    for prov, key in (("gemini", "gem-key"), ("groq", "groq-key"), ("ollama", None)):
        r_ani = client.post(
            "/api/v1/chat/budget",
            json={
                "message": "How do I afford a PS5 without hurting my essentials?",
                "month": active_month,
                "provider": prov,
                "api_key": key,
            },
        )
        assert r_ani.status_code == 200
        d_ani = r_ani.json()
        assert d_ani["engine_used"] == prov
        assert d_ani["needs_ai_setup"] is False
        assert prov in d_ani["reply"]

    assert captured_providers == ["gemini", "groq", "ollama"]
