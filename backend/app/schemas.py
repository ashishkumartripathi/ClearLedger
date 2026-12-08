from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer

Money = Annotated[
    Decimal,
    PlainSerializer(lambda v: float(round(v, 2)), return_type=float, when_used="json"),
]


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    name: str
    group_type: str
    color_hex: str


class TransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tx_date: date
    amount: Money
    direction: Literal["debit", "credit"]
    raw_description: str
    clean_merchant: str
    payment_rail: Optional[str] = None
    category_id: int
    category_slug: Optional[str] = None
    category_name: Optional[str] = None
    category_color: Optional[str] = None
    category_source: str
    confidence: float
    applied_rule_id: Optional[int] = None
    explanation: str
    needs_review: bool
    import_batch_id: Optional[int] = None
    notes: Optional[str] = None
    created_at: datetime


class TransactionCreate(BaseModel):
    tx_date: date
    amount: Decimal = Field(gt=0)
    direction: Literal["debit", "credit"] = "debit"
    raw_description: str = Field(min_length=1, max_length=500)
    category_id: Optional[int] = None
    notes: Optional[str] = None


class QuickEntryRequest(BaseModel):
    text: str = Field(min_length=1, max_length=300)
    direction: Optional[Literal["debit", "credit"]] = None
    category_id: Optional[int] = None


class QuickEntryParsed(BaseModel):
    tx_date: date
    amount: Optional[Money] = None
    clean_merchant: str
    raw_description: str
    direction: Literal["debit", "credit"] = "debit"
    suggested_category_id: Optional[int] = None
    suggested_category_name: Optional[str] = None
    confidence: float = 0.0
    explanation: str = ""


class TransactionCategoryPatch(BaseModel):
    category_id: int
    remember_merchant: bool = False
    match_type: Literal["contains", "exact", "regex"] = "contains"


class ImportBatchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    filename: str
    rows_total: int
    rows_inserted: int
    rows_deduped: int
    created_at: datetime


class CsvPreviewRow(BaseModel):
    tx_date: date
    amount: Money
    direction: Literal["debit", "credit"]
    raw_description: str
    clean_merchant: str
    payment_rail: Optional[str] = None
    category_id: int
    category_name: str
    category_source: str
    confidence: float
    explanation: str
    needs_review: bool
    is_duplicate: bool


class CsvIngestResponse(BaseModel):
    mode: Literal["preview", "commit"]
    filename: str
    rows_total: int
    rows_inserted: int
    rows_deduped: int
    needs_review_count: int
    alerts_created: int
    batch: Optional[ImportBatchOut] = None
    detected_columns: dict[str, Optional[str]] = Field(default_factory=dict)
    headers: list[str] = Field(default_factory=list)
    preview_rows: list[CsvPreviewRow] = Field(default_factory=list)


class CsvPreviewOut(BaseModel):
    filename: str
    rows_total: int
    headers: list[str]
    detected_columns: dict[str, Optional[str]]
    preview_rows: list[CsvPreviewRow]


class RuleCreate(BaseModel):
    priority: int = 50
    match_field: Literal["clean_merchant", "raw_description"] = "clean_merchant"
    match_type: Literal["contains", "exact", "regex"] = "contains"
    pattern: str = Field(min_length=1, max_length=255)
    min_amount: Optional[Decimal] = None
    max_amount: Optional[Decimal] = None
    target_category_id: int
    is_active: bool = True


class RulePatch(BaseModel):
    priority: Optional[int] = None
    match_field: Optional[Literal["clean_merchant", "raw_description"]] = None
    match_type: Optional[Literal["contains", "exact", "regex"]] = None
    pattern: Optional[str] = Field(default=None, min_length=1, max_length=255)
    min_amount: Optional[Decimal] = None
    max_amount: Optional[Decimal] = None
    target_category_id: Optional[int] = None
    is_active: Optional[bool] = None


class RuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    priority: int
    match_field: str
    match_type: str
    pattern: str
    min_amount: Optional[Money] = None
    max_amount: Optional[Money] = None
    target_category_id: int
    target_category_name: Optional[str] = None
    target_category_color: Optional[str] = None
    hit_count: int
    is_active: bool
    created_at: datetime


class BudgetItemIn(BaseModel):
    category_id: int
    monthly_limit: Decimal = Field(ge=0)
    warn_pct: float = Field(default=0.75, ge=0.0, le=1.0)
    alert_pct: float = Field(default=0.90, ge=0.0, le=1.5)
    rollover_enabled: bool = False


class BudgetsPutRequest(BaseModel):
    budgets: list[BudgetItemIn]


class BudgetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category_id: int
    category_slug: str
    category_name: str
    category_color: str
    monthly_limit: Money
    warn_pct: float
    alert_pct: float
    rollover_enabled: bool


class CategoryBudgetStatus(BaseModel):
    category_id: int
    slug: str
    name: str
    group_type: str
    color_hex: str
    spent: Money
    monthly_limit: Money
    pct_used: float
    status: Literal["on_pace", "warning", "over_budget", "unbudgeted"]
    tx_count: int


class AnalyticsSummaryOut(BaseModel):
    month: str
    currency: str
    total_spent: Money
    total_income: Money
    net_cashflow: Money
    total_budget: Money
    safe_to_spend_today: Money
    month_elapsed_pct: float
    days_in_month: int
    days_remaining: int
    needs_review_count: int
    needs_review_month_count: int
    needs_review_total_count: int
    unread_alerts_count: int
    categories: list[CategoryBudgetStatus]


class MonthlyTrendPoint(BaseModel):
    month: str
    total_spent: Money
    total_income: Money
    by_category: dict[str, float]


class TrendsOut(BaseModel):
    months: list[MonthlyTrendPoint]
    top_categories: list[CategoryOut]


class HeatmapDay(BaseModel):
    date: date
    day: int
    amount: Money
    tx_count: int
    intensity: int  # 0..4


class HeatmapOut(BaseModel):
    month: str
    max_daily_spend: Money
    days: list[HeatmapDay]


class AnomalyAlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    transaction_id: int
    tx_date: date
    tx_amount: Money
    clean_merchant: str
    raw_description: str
    category_name: str
    alert_type: str
    severity: str
    baseline_metric: Optional[float] = None
    reasons: list[str]
    message: str
    status: str
    created_at: datetime


class AlertStatusPatch(BaseModel):
    status: Literal["unread", "acknowledged", "marked_normal"]


class RetrainOut(BaseModel):
    status: str
    samples_used: int
    classes_count: int
    model_type: str
    artifact_path: Optional[str] = None


class MlStatusOut(BaseModel):
    trained: bool
    samples: int
    classes: int
    last_trained_at: Optional[str] = None


class ReapplyRulesRequest(BaseModel):
    scope: Literal["uncategorized", "all_non_manual"] = "uncategorized"


class ReapplyRulesOut(BaseModel):
    updated_count: int


class RecurringItemOut(BaseModel):
    merchant: str
    category_name: str
    avg_amount: Money
    cadence_days: int
    next_expected_date: date
    occurrences: int


class RecurringBillsOut(BaseModel):
    items: list[RecurringItemOut]
    monthly_commitment_total: Money


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class BudgetChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    month: Optional[str] = None
    history: list[ChatTurn] = Field(default_factory=list, max_length=12)
    provider: Literal["auto", "local", "gemini", "groq", "openai", "openrouter", "ollama"] = "auto"
    api_key: Optional[str] = None
    model: Optional[str] = None


class ProposedBudgetItem(BaseModel):
    category_id: int
    category_name: str
    current_limit: Optional[float] = None
    suggested_limit: float
    reason: str


class BudgetChatResponse(BaseModel):
    reply: str
    engine_used: str
    needs_ai_setup: bool = False
    proposed_budgets: list[ProposedBudgetItem] = Field(default_factory=list)
    follow_up_prompts: list[str] = Field(default_factory=list)
    disclaimer: str


class ChatStatusRequest(BaseModel):
    provider: Literal["auto", "local", "gemini", "groq", "openai", "openrouter", "ollama"] = "auto"
    api_key: Optional[str] = None


class ChatStatusOut(BaseModel):
    active_provider: str
    ai_connected: bool
    available_providers: list[str]


class BulkBudgetItemIn(BaseModel):
    category_id: int
    monthly_limit: Decimal = Field(ge=0)


class DemoSeedOut(BaseModel):
    transactions_inserted: int
    budgets_created: int
    rules_created: int
    alerts_created: int
    active_month: str
