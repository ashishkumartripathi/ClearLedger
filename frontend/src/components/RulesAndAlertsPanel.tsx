import React, { useState } from "react";
import { AlertTriangle, BrainCircuit, Check, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { api, formatMoney } from "../api/client";
import type { AnomalyAlert, Category, RetrainResponse, Rule } from "../types";

interface RulesAndAlertsPanelProps {
  rules: Rule[];
  alerts: AnomalyAlert[];
  categories: Category[];
  currency: string;
  onRefresh: () => void;
}

export const RulesAndAlertsPanel: React.FC<RulesAndAlertsPanelProps> = ({
  rules,
  alerts,
  categories,
  currency,
  onRefresh,
}) => {
  const [pattern, setPattern] = useState("");
  const [targetCatId, setTargetCatId] = useState<number>(categories[0]?.id ?? 1);
  const [matchType, setMatchType] = useState<"contains" | "exact" | "regex">("contains");
  const [retrainInfo, setRetrainInfo] = useState<RetrainResponse | null>(null);
  const [retraining, setRetraining] = useState(false);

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
    } finally {
      setRetraining(false);
    }
  };

  const handleAlertStatus = async (id: number, status: "acknowledged" | "marked_normal") => {
    await api.patchAlert(id, status);
    onRefresh();
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Calm Alerts Panel */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-amber-500" />
              Calm Informational Alerts ({alerts.filter((a) => a.status === "unread").length} unread)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Informational notice based on your own transaction history — not financial advice.
            </p>
          </div>
        </div>

        {alerts.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            No unusual spending notices detected in your history.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {alerts.map((a) => {
              const baseline = a.baseline_metric ?? 0;
              const maxBar = Math.max(a.tx_amount, baseline, 1);
              const txPct = Math.round((a.tx_amount / maxBar) * 100);
              const basePct = Math.round((baseline / maxBar) * 100);

              return (
                <div
                  key={a.id}
                  className={`rounded-lg border p-3 text-xs space-y-2 ${
                    a.status === "unread"
                      ? "border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20"
                      : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 opacity-75"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                      <span>{a.clean_merchant}</span>
                      <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {a.alert_type.replace(/_/g, " ")}
                      </span>
                    </div>
                    <span className="font-semibold tabular-nums">
                      {formatMoney(a.tx_amount, currency)}
                    </span>
                  </div>

                  {/* Visual Comparison Bar: This Transaction vs Your Median */}
                  {baseline > 0 && (
                    <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-2">
                        <span className="w-24 shrink-0">This Tx</span>
                        <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full bg-amber-500 rounded-full" style={{ width: `${txPct}%` }} />
                        </div>
                        <span className="w-20 text-right tabular-nums">{formatMoney(a.tx_amount, currency)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-24 shrink-0">Your Baseline</span>
                        <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full bg-slate-500 rounded-full" style={{ width: `${basePct}%` }} />
                        </div>
                        <span className="w-20 text-right tabular-nums">{formatMoney(baseline, currency)}</span>
                      </div>
                    </div>
                  )}

                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{a.message}</p>

                  {a.status === "unread" && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleAlertStatus(a.id, "acknowledged")}
                        className="px-2.5 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" /> Got it
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAlertStatus(a.id, "marked_normal")}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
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

      {/* Transparent Rules Manager + ML Retrain */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tier-1 User Rules ({rules.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Highest-precedence deterministic rules evaluated before heuristics & ML
            </p>
          </div>
          <button
            type="button"
            onClick={handleRetrain}
            disabled={retraining}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5"
          >
            <BrainCircuit className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {retraining ? "Training..." : "Retrain ML"}
          </button>
        </div>

        {retrainInfo && (
          <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
            ML status: <strong>{retrainInfo.status}</strong> · {retrainInfo.model_type} ·{" "}
            {retrainInfo.samples_used} samples across {retrainInfo.classes_count} categories
          </div>
        )}

        <form onSubmit={handleAddRule} className="flex flex-wrap gap-2">
          <select
            value={matchType}
            onChange={(e) => setMatchType(e.target.value as "contains" | "exact" | "regex")}
            className="px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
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
            className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <select
            value={targetCatId}
            onChange={(e) => setTargetCatId(Number(e.target.value))}
            className="px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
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
            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>

        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
          {rules.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No custom rules yet.
            </div>
          ) : (
            rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-100 dark:border-slate-800 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={r.is_active}
                    onChange={() => handleToggleRule(r)}
                  />
                  <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                    [{r.match_type}] "{r.pattern}"
                  </span>
                  <span className="text-slate-400">→</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {r.target_category_name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {r.hit_count} hits
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(r.id)}
                    className="p-1 text-slate-400 hover:text-rose-600"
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
