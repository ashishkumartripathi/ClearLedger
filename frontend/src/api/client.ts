import type {
  AnalyticsSummary,
  AnomalyAlert,
  Budget,
  BudgetChatResponse,
  Category,
  ChatStatusResponse,
  ChatTurn,
  CsvIngestResponse,
  CsvPreviewResponse,
  DemoSeedResponse,
  HeatmapResponse,
  ImportBatch,
  MlStatusResponse,
  ProviderChoice,
  QuickEntryParsed,
  ReapplyRulesResponse,
  RecurringBillsResponse,
  RetrainResponse,
  Rule,
  Transaction,
  TrendsResponse,
} from "../types";

const API_BASE = "/api/v1";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    headers: init?.body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    ...init,
  });
  const contentType = res.headers.get("content-type") ?? "";
  if (!res.ok) {
    let msg = `Request failed (${res.status}) for ${url}`;
    if (contentType.includes("application/json")) {
      try {
        const err = await res.json();
        if (err?.detail) msg = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
      } catch {
        // ignore parse error
      }
    }
    throw new Error(msg);
  }
  if (!contentType.includes("application/json")) {
    throw new Error(
      `Expected JSON from ${url} (HTTP ${res.status}), but received '${contentType || "unknown"}'.`
    );
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<{ status: string; app: string }>("/health"),
  seedDemo: () => request<DemoSeedResponse>("/demo/seed", { method: "POST" }),
  resetDemo: () => request<{ status: string }>("/demo/reset", { method: "DELETE" }),

  getCategories: () => request<Category[]>("/categories"),
  getBudgets: () => request<Budget[]>("/budgets"),
  putBudgets: (
    budgets: { category_id: number; monthly_limit: number; warn_pct?: number; alert_pct?: number }[]
  ) =>
    request<Budget[]>("/budgets", {
      method: "PUT",
      body: JSON.stringify({ budgets }),
    }),
  bulkBudgets: (items: { category_id: number; monthly_limit: number }[]) =>
    request<Budget[]>("/budgets/bulk", {
      method: "POST",
      body: JSON.stringify(items),
    }),
  chatBudget: (payload: {
    message: string;
    month: string;
    history: ChatTurn[];
    provider: ProviderChoice;
    api_key?: string | null;
    model?: string | null;
  }) =>
    request<BudgetChatResponse>("/chat/budget", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  chatStatus: (payload?: { provider?: ProviderChoice; api_key?: string | null }) =>
    request<ChatStatusResponse>("/chat/status", {
      method: "POST",
      body: JSON.stringify({ provider: payload?.provider ?? "auto", api_key: payload?.api_key ?? null }),
    }),

  getSummary: (month: string) =>
    request<AnalyticsSummary>(`/analytics/summary?month=${encodeURIComponent(month)}`),
  getTrends: (months = 6) => request<TrendsResponse>(`/analytics/trends?months=${months}`),
  getHeatmap: (month: string) =>
    request<HeatmapResponse>(`/analytics/heatmap?month=${encodeURIComponent(month)}`),
  getRecurring: () => request<RecurringBillsResponse>("/analytics/recurring"),

  getTransactions: (params: {
    month?: string;
    category_id?: number | null;
    needs_review?: boolean | null;
    q?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params.month) sp.set("month", params.month);
    if (params.category_id != null) sp.set("category_id", String(params.category_id));
    if (params.needs_review != null) sp.set("needs_review", String(params.needs_review));
    if (params.q?.trim()) sp.set("q", params.q.trim());
    const qs = sp.toString();
    return request<Transaction[]>(`/transactions${qs ? `?${qs}` : ""}`);
  },

  parseQuickEntry: (text: string) =>
    request<QuickEntryParsed>(`/transactions/quick/parse?text=${encodeURIComponent(text)}`),
  createQuickTransaction: (text: string) =>
    request<Transaction>("/transactions/quick", {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
  createTransaction: (payload: {
    tx_date: string;
    amount: number;
    direction: "debit" | "credit";
    raw_description: string;
    category_id?: number | null;
    notes?: string | null;
  }) =>
    request<Transaction>("/transactions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  patchTransactionCategory: (txId: number, categoryId: number, rememberMerchant: boolean) =>
    request<Transaction>(`/transactions/${txId}/category`, {
      method: "PATCH",
      body: JSON.stringify({
        category_id: categoryId,
        remember_merchant: rememberMerchant,
        match_type: "contains",
      }),
    }),
  deleteTransaction: (txId: number) =>
    request<{ status: string }>(`/transactions/${txId}`, { method: "DELETE" }),

  previewCsv: (
    file: File,
    cols?: {
      date_col?: string;
      description_col?: string;
      amount_col?: string;
      debit_col?: string;
      credit_col?: string;
    }
  ) => {
    const fd = new FormData();
    fd.append("file", file);
    if (cols?.date_col) fd.append("date_col", cols.date_col);
    if (cols?.description_col) fd.append("description_col", cols.description_col);
    if (cols?.amount_col) fd.append("amount_col", cols.amount_col);
    if (cols?.debit_col) fd.append("debit_col", cols.debit_col);
    if (cols?.credit_col) fd.append("credit_col", cols.credit_col);
    return request<CsvPreviewResponse>("/ingest/csv/preview", {
      method: "POST",
      body: fd,
    });
  },
  ingestCsv: (
    file: File,
    mode: "preview" | "commit",
    cols?: {
      date_col?: string;
      description_col?: string;
      amount_col?: string;
      debit_col?: string;
      credit_col?: string;
    }
  ) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("mode", mode);
    if (cols?.date_col) fd.append("date_col", cols.date_col);
    if (cols?.description_col) fd.append("description_col", cols.description_col);
    if (cols?.amount_col) fd.append("amount_col", cols.amount_col);
    if (cols?.debit_col) fd.append("debit_col", cols.debit_col);
    if (cols?.credit_col) fd.append("credit_col", cols.credit_col);
    return request<CsvIngestResponse>("/ingest/csv", {
      method: "POST",
      body: fd,
    });
  },
  getBatches: () => request<ImportBatch[]>("/ingest/batches"),
  deleteBatch: (batchId: number) =>
    request<{ status: string }>(`/ingest/batches/${batchId}`, { method: "DELETE" }),

  getRules: () => request<Rule[]>("/rules"),
  createRule: (payload: {
    priority: number;
    match_field: "clean_merchant" | "raw_description";
    match_type: "contains" | "exact" | "regex";
    pattern: string;
    target_category_id: number;
  }) =>
    request<Rule>("/rules", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  patchRule: (ruleId: number, payload: Partial<Rule>) =>
    request<Rule>(`/rules/${ruleId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteRule: (ruleId: number) =>
    request<{ status: string }>(`/rules/${ruleId}`, { method: "DELETE" }),
  reapplyRules: (scope: "uncategorized" | "all_non_manual" = "uncategorized") =>
    request<ReapplyRulesResponse>("/rules/reapply", {
      method: "POST",
      body: JSON.stringify({ scope }),
    }),

  retrainMl: () => request<RetrainResponse>("/ml/retrain", { method: "POST" }),
  getMlStatus: () => request<MlStatusResponse>("/ml/status"),

  getAlerts: () => request<AnomalyAlert[]>("/alerts"),
  patchAlert: (alertId: number, status: "unread" | "acknowledged" | "marked_normal") =>
    request<AnomalyAlert>(`/alerts/${alertId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  exportUrl: (month: string, fmt: "xlsx" | "csv" | "pdf") =>
    `${API_BASE}/reports/export?month=${encodeURIComponent(month)}&fmt=${fmt}`,
};

export function formatMoney(amount: number, currency = "INR"): string {
  const symbol = currency === "INR" ? "₹" : currency === "USD" ? "$" : currency === "EUR" ? "€" : `${currency} `;
  return `${symbol}${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
