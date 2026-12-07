import React, { useState } from "react";
import { AlertTriangle, BrainCircuit, Check, Plus, RefreshCw, ShieldAlert, Trash2 } from "lucide-react";
import { api, formatMoney } from "../api/client";
import type { AnomalyAlert, Category, MlStatusResponse, RetrainResponse, Rule } from "../types";

interface CalmAlertsFeedProps {
  alerts: AnomalyAlert[];
  currency: string;
  onRefresh: () => void;
  limit?: number;
  title?: string;
}

export const CalmAlertsFeed: React.FC<CalmAlertsFeedProps> = ({
  alerts,
  currency,
  onRefresh,
  limit,
  title = "Calm Informational Alerts",
}) => {
  const visible = limit ? alerts.slice(0, limit) : alerts;
  const unreadCount = alerts.filter((a) => a.status === "unread").length;

  const handleAlertStatus = async (id: number, status: "acknowledged" | "marked_normal") => {
    await api.patchAlert(id, status);
    onRefresh();
  };

  return (
    <div className="warm-card p-6 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white flex items-center gap-2">
          <span className="p-1.5 rounded-xl bg-[#FEF0D8] text-[#B45309]">
            <ShieldAlert className="w-4 h-4" />
          </span>
          {title} ({unreadCount} unread)
        </h3>
        <p className="text-[11px] text-[#5C6F68] mt-1">
          Informational notice based on your own transaction history — not financial advice.
        </p>
      </div>

      {visible.length === 0 ? (
        <div className="py-8 text-center text-xs text-[#5C6F68]">
          No unusual spending notices detected in your history.
        </div>
      ) : (
        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
          {visible.map((a) => {
            const baseline = a.baseline_metric ?? 0;
            const maxBar = Math.max(a.tx_amount, baseline, 1);
            const txPct = Math.round((a.tx_amount / maxBar) * 100);
            const basePct = Math.round((baseline / maxBar) * 100);

            return (
              <div
                key={a.id}
                className={`rounded-2xl p-4 text-xs space-y-2.5 border transition ${
                  a.status === "unread"
                    ? "bg-[#FFF9ED]/85 dark:bg-amber-950/25 border-[#F5D6A7] dark:border-amber-700/40 shadow-sm"
                    : "bg-white/75 dark:bg-slate-950/35 border-[#C7D3CC]/50 opacity-75"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-[#0C1B18] dark:text-slate-100">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>{a.clean_merchant}</span>
                    <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-[#FEF0D8] text-[#B45309] font-semibold">
                      {a.alert_type.replace(/_/g, " ")}
                    </span>
                  </div>
                  <span className="font-extrabold tabular-nums text-[#0C1B18] dark:text-slate-100">
                    {formatMoney(a.tx_amount, currency)}
                  </span>
                </div>

                {baseline > 0 && (
                  <div className="space-y-1.5 text-[11px] text-[#5C6F68]">
                    <div className="flex items-center gap-2">
                      <span className="w-24 shrink-0">This Tx</span>
                      <div className="flex-1 h-2 rounded-full bg-[#E8EFEA] dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#D97706] to-[#EA580C]"
                          style={{ width: `${txPct}%` }}
                        />
                      </div>
                      <span className="w-20 text-right tabular-nums font-bold text-[#0C1B18] dark:text-slate-200">
                        {formatMoney(a.tx_amount, currency)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-24 shrink-0">Your Baseline</span>
                      <div className="flex-1 h-2 rounded-full bg-[#E8EFEA] dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#9EB5AA]"
                          style={{ width: `${basePct}%` }}
                        />
                      </div>
                      <span className="w-20 text-right tabular-nums">
                        {formatMoney(baseline, currency)}
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-[#0C1B18]/80 dark:text-slate-300 leading-relaxed">{a.message}</p>

                {a.status === "unread" && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleAlertStatus(a.id, "acknowledged")}
                      className="px-3.5 py-1.5 rounded-full bg-[#0C1B18] hover:bg-[#152C27] text-white font-semibold flex items-center gap-1 shadow-sm transition"
                    >
                      <Check className="w-3 h-3 text-[#10B981]" /> Got it
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAlertStatus(a.id, "marked_normal")}
                      className="warm-pill px-3.5 py-1.5 hover:bg-white font-semibold text-[#0C1B18] transition"
                    >
                      Normal for me
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface RulesAndAlertsPanelProps {
  rules: Rule[];
  alerts: AnomalyAlert[];
  categories: Category[];
  mlStatus: MlStatusResponse | null;
  currency: string;
  onRefresh: () => void;
}

export const RulesAndAlertsPanel: React.FC<RulesAndAlertsPanelProps> = ({
  rules,
  alerts,
  categories,
  mlStatus,
  currency,
  onRefresh,
}) => {
  const [pattern, setPattern] = useState("");
  const [targetCatId, setTargetCatId] = useState<number>(categories[0]?.id ?? 1);
  const [matchType, setMatchType] = useState<"contains" | "exact" | "regex">("contains");
  const [retrainInfo, setRetrainInfo] = useState<RetrainResponse | null>(null);
  const [retraining, setRetraining] = useState(false);
  const [reapplying, setReapplying] = useState(false);
  const [reapplyMsg, setReapplyMsg] = useState<string | null>(null);

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pattern.trim()) return;
    await api.createRule({
      priority: 30,
      match_field: "clean_merchant",
      match_type: matchType,
      pattern: pattern.trim(),
      target_category_id: targetCatId,
    });
    setPattern("");
    onRefresh();
  };

  const handleToggleRule = async (r: Rule) => {
    await api.patchRule(r.id, { is_active: !r.is_active });
    onRefresh();
  };

  const handleDeleteRule = async (id: number) => {
    await api.deleteRule(id);
    onRefresh();
  };

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      const res = await api.retrainMl();
      setRetrainInfo(res);
      onRefresh();
    } finally {
      setRetraining(false);
    }
  };

  const handleReapply = async () => {
    setReapplying(true);
    setReapplyMsg(null);
    try {
      const res = await api.reapplyRules("uncategorized");
      setReapplyMsg(`Re-applied Tier-1 rules: updated ${res.updated_count} transaction(s).`);
      onRefresh();
    } finally {
      setReapplying(false);
    }
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <CalmAlertsFeed alerts={alerts} currency={currency} onRefresh={onRefresh} />

      {/* Tier-1 User Rules & ML Engine */}
      <div className="warm-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white">
              Tier-1 User Rules & ML Engine ({rules.length})
            </h3>
            <p className="text-xs text-[#5C6F68]">
              Deterministic rules evaluated before heuristics & calibrated ML
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mlStatus && (
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums ${
                  mlStatus.trained
                    ? "bg-[#DFF3EC] text-[#0F766E]"
                    : "bg-[#FEF0D8] text-[#B45309]"
                }`}
              >
                {mlStatus.trained
                  ? `ML Active · ${mlStatus.samples} samples`
                  : `ML Untrained · ${mlStatus.samples} samples`}
              </span>
            )}
            <button
              type="button"
              onClick={handleReapply}
              disabled={reapplying}
              className="warm-pill px-3 py-1.5 hover:bg-white text-xs font-semibold text-[#0C1B18] dark:text-slate-100 flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#D97706] ${reapplying ? "animate-spin" : ""}`} />
              Re-apply Rules
            </button>
            <button
              type="button"
              onClick={handleRetrain}
              disabled={retraining}
              className="warm-pill px-3 py-1.5 hover:bg-white text-xs font-semibold text-[#0C1B18] dark:text-slate-100 flex items-center gap-1.5 transition"
            >
              <BrainCircuit className="w-3.5 h-3.5 text-[#0D9488]" />
              {retraining ? "Training..." : "Retrain ML"}
            </button>
          </div>
        </div>

        {reapplyMsg && (
          <div className="p-3 rounded-2xl bg-[#FEF0D8] text-[11px] font-semibold text-[#B45309]">
            {reapplyMsg}
          </div>
        )}

        {retrainInfo && (
          <div className="p-3 rounded-2xl bg-[#DFF3EC] text-[11px] text-[#0F766E]">
            ML status: <strong>{retrainInfo.status}</strong> · {retrainInfo.model_type} ·{" "}
            {retrainInfo.samples_used} samples across {retrainInfo.classes_count} categories
          </div>
        )}

        <form onSubmit={handleAddRule} className="flex flex-wrap gap-2">
          <select
            value={matchType}
            onChange={(e) => setMatchType(e.target.value as "contains" | "exact" | "regex")}
            className="px-3 py-1.5 text-xs rounded-full border border-[#C7D3CC]/80 dark:border-white/10 bg-white/90 dark:bg-slate-950/60 font-medium text-[#0C1B18] dark:text-slate-100"
          >
            <option value="contains">Contains</option>
            <option value="exact">Exact</option>
            <option value="regex">Regex</option>
          </select>
          <input
            type="text"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            placeholder="Merchant pattern (e.g. blue tokai)"
            className="flex-1 min-w-[140px] px-3 py-1.5 text-xs rounded-full border border-[#C7D3CC]/80 dark:border-white/10 bg-white/90 dark:bg-slate-950/60 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/35"
          />
          <select
            value={targetCatId}
            onChange={(e) => setTargetCatId(Number(e.target.value))}
            className="px-3 py-1.5 text-xs rounded-full border border-[#C7D3CC]/80 dark:border-white/10 bg-white/90 dark:bg-slate-950/60 font-medium text-[#0C1B18] dark:text-slate-100"
          >
            {categories
              .filter((c) => c.slug !== "uncategorized")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-full bg-[#0C1B18] hover:bg-[#152C27] text-white text-xs font-semibold flex items-center gap-1 shadow-sm transition"
          >
            <Plus className="w-3.5 h-3.5 text-[#10B981]" /> Add
          </button>
        </form>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {rules.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#5C6F68]">
              No custom rules yet.
            </div>
          ) : (
            rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-white/85 dark:bg-slate-950/40 shadow-sm text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={r.is_active}
                    onChange={() => handleToggleRule(r)}
                    className="accent-[#0D9488]"
                  />
                  <span className="font-mono text-[#0C1B18] dark:text-slate-200 truncate">
                    [{r.match_type}] "{r.pattern}"
                  </span>
                  <span className="text-[#5C6F68]">→</span>
                  <span className="font-bold text-[#0F766E] dark:text-emerald-400">
                    {r.target_category_name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-[#5C6F68] tabular-nums">
                    {r.hit_count} hits
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(r.id)}
                    className="p-1 text-[#5C6F68] hover:text-[#B45309] rounded-full hover:bg-[#FEF0D8]/70 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
};
