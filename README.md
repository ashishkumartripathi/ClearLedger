# ClearLedger

**Privacy-First, Glass-Box Personal Expense Analyzer**

Repository: [https://github.com/ashishkumartripathi/ClearLedger](https://github.com/ashishkumartripathi/ClearLedger)

ClearLedger runs 100% locally with CSV uploads and natural-language quick entry — no bank credential links, no black-box categorization, and no prescriptive financial advice.

## Key Principles & Architecture

- **Zero-Login Privacy:** Local SQLite storage (`clearledger.db`), CSV ingestion, and instant `Cmd/Ctrl + K` quick entry.
- **3-Tier Glass-Box Categorizer:**
  1. **Tier 1 — User Rules:** Priority-ordered `contains` / `exact` / `regex` rules with optional min/max amount bounds and hit counters.
  2. **Tier 2 — Transparent Heuristics:** Built-in merchant/keyword rules with explicit rule IDs.
  3. **Tier 3 — Calibrated ML Pipeline:** Scikit-learn `ColumnTransformer` (word + char_wb TF-IDF + numeric `StandardScaler`) feeding `CalibratedClassifierCV(LinearSVC)` with automatic `LogisticRegression` fallback for small classes and `< 78%` confidence gating into the **10-Second Needs Review Triage Deck**.
- **Personal Anomaly Engine (Informational Only):**
  - Duplicate charge detection (same merchant + exact amount within 24h)
  - Category-normalized Modified Z-Score (MAD) with zero-MAD safeguard and recurring monthly bill suppression
  - Multivariate `IsolationForest` velocity/novelty detection
  - Every alert is strictly factual and paired with: *"Informational notice based on your own transaction history — not financial advice."*
- **Exact Financial Math:** `Numeric(12, 2)` in SQLite/SQLAlchemy and `Decimal` in Python for all monetary totals.

## Local Development

### 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Run backend tests:

```bash
cd backend
pytest -v
```

### 2. Frontend (React + TypeScript + Vite)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to `http://127.0.0.1:8000`.

For single-process production serving (used on Render), build the frontend first (`cd frontend && npm run build`) and start FastAPI (`cd backend && uvicorn app.main:app --host 0.0.0.0 --port 8000`). FastAPI automatically serves `frontend/dist`.

## Supported CSV Formats

ClearLedger auto-detects date, narration/description, and either a single signed `amount` column (supporting `₹`, `$`, commas, and parenthesized negatives) or split `debit` / `credit` columns:

```csv
Transaction Date,Narration,Amount
10/11/2026,"UPI/P2M/394812/SWIGGY*BLR/pay","(₹1,250.50)"
11/11/2026,"NEFT CR-HDFC0001-ACME CORP SALARY","95,000.00"
```

Overlapping monthly CSV uploads are idempotently deduplicated via SHA-256 while preserving legitimate identical same-day purchases.
