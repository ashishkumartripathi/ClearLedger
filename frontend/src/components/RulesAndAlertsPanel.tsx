import React, { useState } from "react";
import { AlertTriangle, BrainCircuit, Check, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { api, formatMoney } from "../api/client";
import type { AnomalyAlert, Category, RetrainResponse, Rule } from "../types";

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
        <h3 className="text-sm font-bold text-[#111322] dark:text-white flex items-center gap-2">
          <span className="p-1.5 rounded-xl bg-[#FCE6E2] text-[#E85A4F]">
            <ShieldAlert className="w-4 h-4" />
          </span>
          {title} ({unreadCount} unread)
        </h3>
        <p className="text-[11px] text-[#8E8D8A] mt-1">
          Informational notice based on your own transaction history — not financial advice.
        </p>
      </div>

      {visible.length === 0 ? (
        <div className="py-8 text-center text-xs text-[#8E8D8A]">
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
                className={`rounded-2xl p-4 text-xs space-y-2.5 transition ${
                  a.status === "unread"
                    ? "bg-[#FCE6E2]/55 dark:bg-amber-950/25 border border-[#E85A4F]/25 shadow-sm"
                    : "bg-white/75 dark:bg-slate-950/35 border border-[#EAE7DC] opacity-75"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-[#111322] dark:text-slate-100">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#E85A4F]" />
                    <span>{a.clean_merchant}</span>
                    <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-white/85 text-[#E85A4F] font-semibold">
                      {a.alert_type.replace(/_/g, " ")}
                    </span>
                  </div>
                  <span className="font-extrabold tabular-nums text-[#111322] dark:text-slate-100">
                    {formatMoney(a.tx_amount, currency)}
                  </span>
                </div>

                {baseline > 0 && (
                  <div className="space-y-1.5 text-[11px] text-[#8E8D8A]">
                    <div className="flex items-center gap-2">
                      <span className="w-24 shrink-0">This Tx</span>
                      <div className="flex-1 h-2 rounded-full bg-[#EAE7DC] dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#F06D5B] to-[#EC4899]"
                          style={{ width: `${txPct}%` }}
                        />
                      </div>
                      <span className="w-20 text-right tabular-nums font-bold text-[#111322] dark:text-slate-200">
                        {formatMoney(a.tx_amount, currency)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-24 shrink-0">Your Baseline</span>
                      <div className="flex-1 h-2 rounded-full bg-[#EAE7DC] dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#D8C3A5]"
                          style={{ width: `${basePct}%` }}
                        />
                      </div>
                      <span className="w-20 text-right tabular-nums">
                        {formatMoney(baseline, currency)}
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-[#111322]/80 dark:text-slate-300 leading-relaxed">{a.message}</p>

                {a.status === "unread" && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleAlertStatus(a.id, "acknowledged")}
                      className="px-3.5 py-1.5 rounded-full bg-[#111322] text-white font-semibold flex items-center gap-1 shadow-sm hover:opacity-90 transition"
                    >
                      <Check className="w-3 h-3 text-[#F06D5B]" /> Got it
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAlertStatus(a.id, "marked_normal")}
                      className="warm-pill px-3.5 py-1.5 hover:bg-white font-semibold text-[#111322] transition"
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

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <CalmAlertsFeed alerts={alerts} currency={currency} onRefresh={onRefresh} />

      {/* Tier-1 User Rules & ML Engine — Cohesive Warm Card */}
      <div className="warm-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#111322] dark:text-white">
              Tier-1 User Rules & ML Engine ({rules.length})
            </h3>
            <p className="text-xs text-[#8E8D8A]">
              Deterministic rules evaluated before heuristics & calibrated ML
            </p>
          </div>
          <button
            type="button"
            onClick={handleRetrain}
            disabled={retraining}
            className="warm-pill px-3.5 py-1.5 hover:bg-white text-xs font-semibold text-[#111322] dark:text-slate-100 flex items-center gap-1.5 transition"
          >
            <BrainCircuit className="w-3.5 h-3.5 text-[#E85A4F]" />
            {retraining ? "Training..." : "Retrain ML"}
          </button>
        </div>

        {retrainInfo && (
          <div className="p-3 rounded-2xl bg-[#10B981]/10 border border-[#10B981]/25 text-[11px] text-[#047857] dark:text-emerald-300">
            ML status: <strong>{retrainInfo.status}</strong> · {retrainInfo.model_type} ·{" "}
            {retrainInfo.samples_used} samples across {retrainInfo.classes_count} categories
          </div>
        )}

        <form onSubmit={handleAddRule} className="flex flex-wrap gap-2">
          <select
            value={matchType}
            onChange={(e) => setMatchType(e.target.value as "contains" | "exact" | "regex")}
            className="px-3 py-1.5 text-xs rounded-full border border-[#EAE7DC] dark:border-white/10 bg-white/90 dark:bg-slate-950/60 font-medium"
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
            className="flex-1 min-w-[140px] px-3 py-1.5 text-xs rounded-full border border-[#EAE7DC] dark:border-white/10 bg-white/90 dark:bg-slate-950/60 focus:outline-none focus:ring-2 focus:ring-[#E85A4F]/35"
          />
          <select
            value={targetCatId}
            onChange={(e) => setTargetCatId(Number(e.target.value))}
            className="px-3 py-1.5 text-xs rounded-full border border-[#EAE7DC] dark:border-white/10 bg-white/90 dark:bg-slate-950/60 font-medium"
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
            className="px-4 py-1.5 rounded-full bg-[#111322] text-white text-xs font-semibold flex items-center gap-1 shadow-sm hover:opacity-90 transition"
          >
            <Plus className="w-3.5 h-3.5 text-[#F06D5B]" /> Add
          </button>
        </form>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {rules.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#8E8D8A]">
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
                    className="accent-[#E85A4F]"
                  />
                  <span className="font-mono text-[#111322] dark:text-slate-200 truncate">
                    [{r.match_type}] "{r.pattern}"
                  </span>
                  <span className="text-[#8E8D8A]">→</span>
                  <span className="font-bold text-[#E85A4F]">
                    {r.target_category_name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-[#8E8D8A] tabular-nums">
                    {r.hit_count} hits
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(r.id)}
                    className="p-1 text-[#8E8D8A] hover:text-[#E85A4F] rounded-full hover:bg-[#FCE6E2]/60 transition"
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
