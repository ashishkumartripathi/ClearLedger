export interface Category {
  id: number;
  slug: string;
  name: string;
  group_type: "needs" | "wants" | "savings" | "income";
  color_hex: string;
}

export interface Transaction {
  id: number;
  tx_date: string;
  amount: number;
  direction: "debit" | "credit";
  raw_description: string;
  clean_merchant: string;
  payment_rail: string | null;
  category_id: number;
  category_slug: string | null;
  category_name: string | null;
  category_color: string | null;
  category_source: "user_manual" | "user_rule" | "heuristic_rule" | "ml_model" | "uncategorized";
  confidence: number;
  applied_rule_id: number | null;
  explanation: string;
  needs_review: boolean;
  import_batch_id: number | null;
  notes: string | null;
  created_at: string;
}

export interface QuickEntryParsed {
  tx_date: string;
  amount: number | null;
  clean_merchant: string;
  raw_description: string;
  direction: "debit" | "credit";
  suggested_category_id: number | null;
  suggested_category_name: string | null;
  confidence: number;
  explanation: string;
}

export interface ImportBatch {
  id: number;
  filename: string;
  rows_total: number;
  rows_inserted: number;
  rows_deduped: number;
  created_at: string;
}

export interface CsvPreviewRow {
  tx_date: string;
  amount: number;
  direction: "debit" | "credit";
  raw_description: string;
  clean_merchant: string;
  payment_rail: string | null;
  category_id: number;
  category_name: string;
  category_source: string;
  confidence: number;
  explanation: string;
  needs_review: boolean;
  is_duplicate: boolean;
}

export interface CsvIngestResponse {
  mode: "preview" | "commit";
  filename: string;
  rows_total: number;
  rows_inserted: number;
  rows_deduped: number;
  needs_review_count: number;
  alerts_created: number;
  batch: ImportBatch | null;
  detected_columns: Record<string, string | null>;
  headers: string[];
  preview_rows: CsvPreviewRow[];
}

export interface CsvPreviewResponse {
  filename: string;
  rows_total: number;
  headers: string[];
  detected_columns: Record<string, string | null>;
  preview_rows: CsvPreviewRow[];
}

export interface Rule {
  id: number;
  priority: number;
  match_field: "clean_merchant" | "raw_description";
  match_type: "contains" | "exact" | "regex";
  pattern: string;
  min_amount: number | null;
  max_amount: number | null;
  target_category_id: number;
  target_category_name: string | null;
  target_category_color: string | null;
  hit_count: number;
  is_active: boolean;
  created_at: string;
}

export interface Budget {
  id: number;
  category_id: number;
  category_slug: string;
  category_name: string;
  category_color: string;
  monthly_limit: number;
  warn_pct: number;
  alert_pct: number;
  rollover_enabled: boolean;
}

export interface CategoryBudgetStatus {
  category_id: number;
  slug: string;
  name: string;
  group_type: string;
  color_hex: string;
  spent: number;
  monthly_limit: number;
  pct_used: number;
  status: "on_pace" | "warning" | "over_budget" | "unbudgeted";
  tx_count: number;
}

export interface AnalyticsSummary {
  month: string;
  currency: string;
  total_spent: number;
  total_income: number;
  net_cashflow: number;
  total_budget: number;
  safe_to_spend_today: number;
  month_elapsed_pct: number;
  days_in_month: number;
  days_remaining: number;
  needs_review_count: number;
  needs_review_month_count: number;
  needs_review_total_count: number;
  unread_alerts_count: number;
  categories: CategoryBudgetStatus[];
}

export interface MonthlyTrendPoint {
  month: string;
  total_spent: number;
  total_income: number;
  by_category: Record<string, number>;
}

export interface TrendsResponse {
  months: MonthlyTrendPoint[];
  top_categories: Category[];
}

export interface HeatmapDay {
  date: string;
  day: number;
  amount: number;
  tx_count: number;
  intensity: number;
}

export interface HeatmapResponse {
  month: string;
  max_daily_spend: number;
  days: HeatmapDay[];
}

export interface AnomalyAlert {
  id: number;
  transaction_id: number;
  tx_date: string;
  tx_amount: number;
  clean_merchant: string;
  raw_description: string;
  category_name: string;
  alert_type: "duplicate_charge" | "high_amount_mad" | "multivariate_outlier";
  severity: "info" | "notable";
  baseline_metric: number | null;
  reasons: string[];
  message: string;
  status: "unread" | "acknowledged" | "marked_normal";
  created_at: string;
}

export interface RetrainResponse {
  status: string;
  samples_used: number;
  classes_count: number;
  model_type: string;
  artifact_path: string | null;
}

export interface MlStatusResponse {
  trained: boolean;
  samples: number;
  classes: number;
  last_trained_at: string | null;
}

export interface ReapplyRulesResponse {
  updated_count: number;
}

export interface RecurringItem {
  merchant: string;
  category_name: string;
  avg_amount: number;
  cadence_days: number;
  next_expected_date: string;
  occurrences: number;
}

export interface RecurringBillsResponse {
  items: RecurringItem[];
  monthly_commitment_total: number;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ProposedBudgetItem {
  category_id: number;
  category_name: string;
  current_limit: number | null;
  suggested_limit: number;
  reason: string;
}

export type ProviderChoice =
  | "auto"
  | "local"
  | "gemini"
  | "groq"
  | "openai"
  | "openrouter"
  | "ollama";

export interface BudgetChatResponse {
  reply: string;
  engine_used: string;
  needs_ai_setup?: boolean;
  proposed_budgets: ProposedBudgetItem[];
  follow_up_prompts: string[];
  disclaimer: string;
}

export interface ChatStatusResponse {
  active_provider: string;
  ai_connected: boolean;
  available_providers: string[];
}

export interface DemoSeedResponse {
  transactions_inserted: number;
  budgets_created: number;
  rules_created: number;
  alerts_created: number;
  active_month: string;
}
