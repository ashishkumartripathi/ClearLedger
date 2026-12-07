import csv
import hashlib
import io
import re
from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Optional

import pandas as pd


DATE_COL_CANDIDATES = [
    "tx_date",
    "date",
    "transaction date",
    "txn date",
    "value date",
    "posting date",
    "trans date",
]

DESC_COL_CANDIDATES = [
    "raw_description",
    "description",
    "narration",
    "particulars",
    "details",
    "transaction details",
    "merchant",
    "memo",
    "remarks",
]

AMOUNT_COL_CANDIDATES = ["amount", "amt", "transaction amount", "txn amount", "value"]
DEBIT_COL_CANDIDATES = ["debit", "withdrawal", "withdrawal amt", "dr", "paid out", "debit amount"]
CREDIT_COL_CANDIDATES = ["credit", "deposit", "deposit amt", "cr", "paid in", "credit amount"]
DIRECTION_COL_CANDIDATES = ["direction", "type", "dr/cr", "cr/dr", "tx_type"]

RAIL_PATTERNS = [
    ("UPI", re.compile(r"\bUPI\b|UPI/|UPI-", re.IGNORECASE)),
    ("NEFT", re.compile(r"\bNEFT\b", re.IGNORECASE)),
    ("IMPS", re.compile(r"\bIMPS\b", re.IGNORECASE)),
    ("ATM", re.compile(r"\bATM\b|CASH\s+WDL", re.IGNORECASE)),
    ("CARD", re.compile(r"\b(POS|CARD|VISA|MASTERCARD|RUPAY|DEBIT\s+CARD|CREDIT\s+CARD)\b|\d{4}[xX*]{4,}\d{4}", re.IGNORECASE)),
]

NOISE_TOKENS_RE = re.compile(
    r"\b(UPI|P2M|P2A|POS|NEFT|IMPS|RTGS|ATM|DR|CR|REF|TXN|PAYMENT|PAY|ORDER|BILL|BLR|MUM|DEL|HYD|CHE|PUN|IND|IN|COM)\b",
    re.IGNORECASE,
)
UPI_HANDLE_RE = re.compile(r"@[a-z0-9._-]+", re.IGNORECASE)
CARD_MASK_RE = re.compile(r"\b\d{4}[xX*]{2,}\d{2,4}\b")
LONG_NUM_RE = re.compile(r"\b\d{4,}\b")
IFSC_RE = re.compile(r"\b[a-z]{4}0[a-z0-9]{6}\b", re.IGNORECASE)


@dataclass
class ParsedCsvRow:
    tx_date: date
    amount: Decimal
    direction: str
    raw_description: str
    clean_merchant: str
    payment_rail: Optional[str]


def detect_payment_rail(raw_description: str) -> Optional[str]:
    for rail, pattern in RAIL_PATTERNS:
        if pattern.search(raw_description):
            return rail
    return None


def normalize_merchant(raw_description: str) -> tuple[str, Optional[str]]:
    """Extract canonical lowercase merchant name and payment rail from noisy narration."""
    rail = detect_payment_rail(raw_description)
    text = raw_description.strip()

    # Handle slash/dash delimited UPI strings like UPI/P2M/394812/SWIGGY*BLR/pay
    text = UPI_HANDLE_RE.sub(" ", text)
    text = CARD_MASK_RE.sub(" ", text)
    text = IFSC_RE.sub(" ", text)

    # Replace separators with spaces
    cleaned = re.sub(r"[/\\|*_~:,;()\[\]{}]+", " ", text)
    cleaned = re.sub(r"[-]+", " ", cleaned)

    # Remove noise prefixes/suffixes and long reference numbers
    cleaned = LONG_NUM_RE.sub(" ", cleaned)
    cleaned = NOISE_TOKENS_RE.sub(" ", cleaned)

    # Keep alphanumeric words, collapse whitespace, strip trailing punctuation
    tokens = [
        tok.lower().strip(".,;:'\"!?-")
        for tok in re.findall(r"[A-Za-z][A-Za-z0-9&'.]{1,}", cleaned)
    ]
    # Filter single-letter noise except meaningful ones
    tokens = [t for t in tokens if len(t) > 1 and t not in {"the", "for", "from", "to", "via", "and"}]

    if not tokens:
        fallback = re.sub(r"[^a-z0-9 ]+", " ", raw_description.lower()).strip()
        return (fallback[:64] or "unknown"), rail

    # Keep up to first 4 meaningful tokens for clean canonical merchant
    merchant = " ".join(tokens[:4]).strip(".,;:- ")
    return merchant[:120], rail


def parse_money(value: object) -> Optional[Decimal]:
    """Parse currency string with symbols, commas, or parenthesized negatives into Decimal."""
    if value is None:
        return None
    if isinstance(value, (int, float, Decimal)):
        if pd.isna(value):
            return None
        return Decimal(str(value)).quantize(Decimal("0.01"))

    s = str(value).strip()
    if not s or s.lower() in {"nan", "none", "null", "-", "--", "n/a"}:
        return None

    is_negative = False
    if s.startswith("(") and s.endswith(")"):
        is_negative = True
        s = s[1:-1].strip()

    # Check trailing CR/DR markers
    upper = s.upper()
    if upper.endswith("DR"):
        is_negative = True
        s = s[:-2].strip()
    elif upper.endswith("CR"):
        s = s[:-2].strip()

    # Strip currency symbols & commas & spaces
    s = re.sub(r"[₹$€£,\s]", "", s)
    s = re.sub(r"^(INR|USD|EUR|GBP|RS\.?)", "", s, flags=re.IGNORECASE).strip()

    if not s:
        return None

    try:
        dec = Decimal(s)
    except InvalidOperation:
        return None

    if is_negative and dec > 0:
        dec = -dec
    return dec.quantize(Decimal("0.01"))


def parse_tx_date(value: object) -> Optional[date]:
    """Parse common ISO, Indian (DD/MM/YYYY), and US date formats."""
    if value is None:
        return None
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    if isinstance(value, datetime):
        return value.date()

    s = str(value).strip()
    if not s or s.lower() in {"nan", "none", "nat"}:
        return None

    # Try ISO first
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%d/%m/%Y", "%d-%m-%Y", "%d-%b-%Y", "%d %b %Y", "%d/%m/%y", "%m/%d/%Y"):
        try:
            return datetime.strptime(s[:20], fmt).date()
        except ValueError:
            continue

    try:
        parsed = pd.to_datetime(s, dayfirst=True, errors="coerce")
        if pd.notna(parsed):
            return parsed.date()
    except Exception:
        pass
    return None


def _find_column(columns: list[str], candidates: list[str], override: Optional[str] = None) -> Optional[str]:
    if override:
        for col in columns:
            if col.strip().lower() == override.strip().lower():
                return col
    lower_map = {col.strip().lower(): col for col in columns}
    for cand in candidates:
        if cand in lower_map:
            return lower_map[cand]
    # Substring fallback
    for cand in candidates:
        for low, orig in lower_map.items():
            if cand in low:
                return orig
    return None


def parse_csv_bytes(
    content: bytes,
    date_col: Optional[str] = None,
    description_col: Optional[str] = None,
    amount_col: Optional[str] = None,
    debit_col: Optional[str] = None,
    credit_col: Optional[str] = None,
) -> tuple[list[ParsedCsvRow], dict[str, Optional[str]]]:
    """Parse messy bank CSV bytes into normalized ParsedCsvRow records."""
    text = content.decode("utf-8-sig", errors="replace")
    reader = csv.reader(io.StringIO(text))
    raw_rows = [r for r in reader if any(cell.strip() for cell in r)]
    if not raw_rows:
        return [], {}

    # Find header row (first row with >= 2 non-empty cells and at least one known keyword)
    header_idx = 0
    for idx, row in enumerate(raw_rows[:10]):
        joined = " ".join(c.strip().lower() for c in row)
        if len([c for c in row if c.strip()]) >= 2 and any(
            kw in joined for kw in ("date", "desc", "narration", "amount", "debit", "credit", "particulars")
        ):
            header_idx = idx
            break

    headers = [h.strip() for h in raw_rows[header_idx]]
    data_rows = raw_rows[header_idx + 1 :]
    df = pd.DataFrame(data_rows, columns=headers)

    cols = list(df.columns)
    c_date = _find_column(cols, DATE_COL_CANDIDATES, date_col)
    c_desc = _find_column(cols, DESC_COL_CANDIDATES, description_col)
    c_amt = _find_column(cols, AMOUNT_COL_CANDIDATES, amount_col)
    c_deb = _find_column(cols, DEBIT_COL_CANDIDATES, debit_col)
    c_cred = _find_column(cols, CREDIT_COL_CANDIDATES, credit_col)
    c_dir = _find_column(cols, DIRECTION_COL_CANDIDATES)

    if not c_date or not c_desc or (not c_amt and not (c_deb or c_cred)):
        raise ValueError(
            f"Could not detect required CSV columns (date={c_date}, description={c_desc}, "
            f"amount={c_amt}, debit={c_deb}, credit={c_cred})."
        )

    detected = {
        "date": c_date,
        "description": c_desc,
        "amount": c_amt,
        "debit": c_deb,
        "credit": c_cred,
        "direction": c_dir,
        "headers": cols,
    }

    parsed_rows: list[ParsedCsvRow] = []
    for _, row in df.iterrows():
        tx_dt = parse_tx_date(row.get(c_date))
        raw_desc = str(row.get(c_desc, "")).strip()
        if tx_dt is None or not raw_desc:
            continue

        amount: Optional[Decimal] = None
        direction = "debit"

        if c_deb or c_cred:
            deb_val = parse_money(row.get(c_deb)) if c_deb else None
            cred_val = parse_money(row.get(c_cred)) if c_cred else None
            if deb_val is not None and abs(deb_val) > 0:
                amount = abs(deb_val)
                direction = "debit"
            elif cred_val is not None and abs(cred_val) > 0:
                amount = abs(cred_val)
                direction = "credit"
        if amount is None and c_amt:
            amt_val = parse_money(row.get(c_amt))
            if amt_val is not None and amt_val != 0:
                if amt_val < 0:
                    amount = abs(amt_val)
                    direction = "debit"
                else:
                    amount = amt_val
                    # Check explicit direction column if present, else default heuristic:
                    # In many bank exports positive in signed column = credit, OR all positive = debit unless CR.
                    if c_dir:
                        dir_str = str(row.get(c_dir, "")).strip().lower()
                        direction = "credit" if dir_str in {"cr", "credit", "c", "deposit", "in"} else "debit"
                    else:
                        # If there were negative numbers in the CSV, positive means credit;
                        # if no direction col and positive, check description or treat positive as credit if negative values exist.
                        direction = "credit" if _has_negative_amounts(df[c_amt]) else "debit"

        if amount is None or amount <= 0:
            continue

        clean_merchant, rail = normalize_merchant(raw_desc)
        parsed_rows.append(
            ParsedCsvRow(
                tx_date=tx_dt,
                amount=amount.quantize(Decimal("0.01")),
                direction=direction,
                raw_description=raw_desc,
                clean_merchant=clean_merchant,
                payment_rail=rail,
            )
        )

    return parsed_rows, detected


def _has_negative_amounts(series: pd.Series) -> bool:
    for val in series.head(50):
        parsed = parse_money(val)
        if parsed is not None and parsed < 0:
            return True
    return False


def compute_dedup_hash(
    user_id: int,
    tx_date: date,
    amount: Decimal,
    direction: str,
    clean_merchant: str,
    intra_day_index: int = 0,
) -> str:
    """Compute SHA-256 fingerprint preserving intra-day identical purchases."""
    amt_str = f"{amount.quantize(Decimal('0.01')):.2f}"
    payload = f"{user_id}|{tx_date.isoformat()}|{amt_str}|{direction}|{clean_merchant}|{intra_day_index}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def assign_batch_dedup_hashes(user_id: int, rows: list[ParsedCsvRow]) -> list[str]:
    """Assign occurrence-indexed SHA-256 hashes for a CSV batch."""
    counts: Counter[tuple[date, str, str, str]] = Counter()
    hashes: list[str] = []
    for row in rows:
        key = (row.tx_date, f"{row.amount:.2f}", row.direction, row.clean_merchant)
        idx = counts[key]
        counts[key] += 1
        hashes.append(
            compute_dedup_hash(
                user_id=user_id,
                tx_date=row.tx_date,
                amount=row.amount,
                direction=row.direction,
                clean_merchant=row.clean_merchant,
                intra_day_index=idx,
            )
        )
    return hashes


def parse_quick_entry(text: str, reference_date: Optional[date] = None) -> dict:
    """Parse natural quick entry like '450 uber airport yesterday' or '380 coffee blue tokai'."""
    today = reference_date or date.today()
    working = text.strip()
    tx_dt = today

    # Date keywords
    if re.search(r"\byesterday\b", working, re.IGNORECASE):
        tx_dt = today - timedelta(days=1)
        working = re.sub(r"\byesterday\b", " ", working, flags=re.IGNORECASE)
    elif re.search(r"\btoday\b", working, re.IGNORECASE):
        tx_dt = today
        working = re.sub(r"\btoday\b", " ", working, flags=re.IGNORECASE)
    else:
        iso_match = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", working)
        if iso_match:
            parsed = parse_tx_date(iso_match.group(1))
            if parsed:
                tx_dt = parsed
                working = working.replace(iso_match.group(1), " ")

    # Direction detection
    direction = "debit"
    if re.search(r"^\s*\+|\b(salary|refund|cashback|received|income|credited)\b", working, re.IGNORECASE):
        direction = "credit"

    # Amount extraction
    amount: Optional[Decimal] = None
    amt_match = re.search(r"[+-]?\s*[₹$€£]?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?", working)
    if amt_match:
        raw_num = amt_match.group(0)
        parsed_amt = parse_money(raw_num.lstrip("+"))
        if parsed_amt is not None and parsed_amt > 0:
            amount = abs(parsed_amt)
            working = working[: amt_match.start()] + " " + working[amt_match.end() :]

    remaining = re.sub(r"\s+", " ", working).strip()
    raw_desc = remaining if remaining else text.strip()
    clean_merchant, _ = normalize_merchant(raw_desc)

    return {
        "tx_date": tx_dt,
        "amount": amount,
        "direction": direction,
        "raw_description": raw_desc,
        "clean_merchant": clean_merchant,
    }
