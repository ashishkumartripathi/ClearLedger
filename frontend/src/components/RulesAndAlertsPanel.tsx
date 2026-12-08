import React, { useState } from "react";
import { AlertTriangle, BrainCircuit, Check, Plus, RefreshCw, ShieldAlert, Trash2 } from "lucide-react";
import { api, formatMoney } from "../api/client";
import type { AnomalyAlert, Category, MlStatusResponse, RetrainResponse, Rule } from "../types";
import { SpotlightCard } from "./SpotlightCard";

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
    <SpotlightCard className="p-6 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-white flex items-center gap-2">
          <span className="p-1.5 rounded-xl bg-[#FF5500]/10 dark:bg-[#FF5500]/15 border border-[#FF5500]/30 text-[#FF5500]">
            <ShieldAlert className="w-4 h-4" />
          </span>
          {title} ({unreadCount} unread)
        </h3>
        <p className="text-[11px] text-neutral-500 dark:text-[#737373] mt-1">
          Informational notice based on your own transaction history — not financial advice.
        </p>
      </div>

      {visible.length === 0 ? (
        <div className="py-8 text-center text-xs text-neutral-400 dark:text-[#737373]">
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
                    ? "bg-orange-50/70 dark:bg-[#16100C] border-[#FF5500]/35"
                    : "bg-[#F8F8FA] dark:bg-[#0B0B0B]/70 border-neutral-200 dark:border-[#242424] opacity-70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-[#0A0A0A] dark:text-white">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#FF5500]" />
                    <span>{a.clean_merchant}</span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-[#FF5500]/10 dark:bg-[#FF5500]/15 border border-[#FF5500]/30 text-[#FF5500] dark:text-[#FF8C38] font-medium">
                      {a.alert_type.replace(/_/g, " ")}
                    </span>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-[#FF5500] dark:text-[#FF8C38]">
                    {formatMoney(a.tx_amount, currency)}
                  </span>
                </div>

                {baseline > 0 && (
                  <div className="space-y-1.5 text-[11px] text-neutral-600 dark:text-[#9A9A9A]">
                    <div className="flex items-center gap-2">
                      <span className="w-24 shrink-0">This Tx</span>
                      <div className="flex-1 h-2 rounded-full bg-neutral-200 dark:bg-[#242424] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#FF5500] to-[#FF8C38]"
                          style={{ width: `${txPct}%` }}
                        />
                      </div>
                      <span className="w-20 text-right font-mono tabular-nums font-semibold text-[#0A0A0A] dark:text-white">
                        {formatMoney(a.tx_amount, currency)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-24 shrink-0">Your Baseline</span>
                      <div className="flex-1 h-2 rounded-full bg-neutral-200 dark:bg-[#242424] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-neutral-400 dark:bg-[#404040]"
                          style={{ width: `${basePct}%` }}
                        />
                      </div>
                      <span className="w-20 text-right font-mono tabular-nums text-neutral-500 dark:text-[#9A9A9A]">
                        {formatMoney(baseline, currency)}
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-neutral-700 dark:text-[#D4D4D4] leading-relaxed">{a.message}</p>

                {a.status === "unread" && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleAlertStatus(a.id, "acknowledged")}
                      className="px-3.5 py-1.5 rounded-full bg-[#FF5500] hover:bg-[#FF6B1A] text-white dark:text-black font-bold flex items-center gap-1 transition"
                    >
                      <Check className="w-3 h-3" /> Got it
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAlertStatus(a.id, "marked_normal")}
                      className="px-3.5 py-1.5 rounded-full border border-neutral-200 dark:border-[#242424] hover:border-[#FF5500]/50 text-neutral-700 dark:text-[#D4D4D4] font-medium transition"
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
    </SpotlightCard>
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
      <SpotlightCard className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-white">
              Tier-1 User Rules & ML Engine ({rules.length})
            </h3>
            <p className="text-xs text-neutral-500 dark:text-[#9A9A9A]">
              Deterministic rules evaluated before heuristics & calibrated ML
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mlStatus && (
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold tabular-nums border ${
                  mlStatus.trained
                    ? "bg-[#FF5500]/10 dark:bg-[#FF5500]/15 border-[#FF5500]/30 text-[#FF5500] dark:text-[#FF8C38]"
                    : "bg-[#F5F5F7] dark:bg-[#0E0E0E] border-neutral-200 dark:border-[#242424] text-neutral-500 dark:text-[#9A9A9A]"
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
              className="px-3 py-1.5 rounded-full bg-[#F5F5F7] dark:bg-[#0E0E0E] border border-neutral-200 dark:border-[#242424] hover:border-[#FF5500] text-xs font-medium text-neutral-700 dark:text-[#D4D4D4] flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#FF5500] ${reapplying ? "animate-spin" : ""}`} />
              Re-apply Rules
            </button>
            <button
              type="button"
              onClick={handleRetrain}
              disabled={retraining}
              className="px-3 py-1.5 rounded-full bg-[#F5F5F7] dark:bg-[#0E0E0E] border border-neutral-200 dark:border-[#242424] hover:border-[#FF5500] text-xs font-medium text-neutral-700 dark:text-[#D4D4D4] flex items-center gap-1.5 transition"
            >
              <BrainCircuit className="w-3.5 h-3.5 text-[#FF5500]" />
              {retraining ? "Training..." : "Retrain ML"}
            </button>
          </div>
        </div>

        {reapplyMsg && (
          <div className="p-3 rounded-2xl bg-[#FF5500]/10 border border-[#FF5500]/30 text-[11px] font-medium text-[#FF5500] dark:text-[#FF8C38]">
            {reapplyMsg}
          </div>
        )}

        {retrainInfo && (
          <div className="p-3 rounded-2xl bg-[#F5F5F7] dark:bg-[#141414] border border-neutral-200 dark:border-[#2A2A2A] text-[11px] font-mono text-neutral-700 dark:text-[#D4D4D4]">
            ML status: <strong className="text-[#FF5500] dark:text-[#FF8C38]">{retrainInfo.status}</strong> ·{" "}
            {retrainInfo.model_type} · {retrainInfo.samples_used} samples across{" "}
            {retrainInfo.classes_count} categories
          </div>
        )}

        <form onSubmit={handleAddRule} className="flex flex-wrap gap-2">
          <select
            value={matchType}
            onChange={(e) => setMatchType(e.target.value as "contains" | "exact" | "regex")}
            className="px-3 py-1.5 text-xs rounded-full border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#0B0B0B] text-neutral-700 dark:text-[#D4D4D4] dark:[color-scheme:dark]"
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
            className="flex-1 min-w-[140px] px-3 py-1.5 text-xs rounded-full border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#0B0B0B] text-[#0A0A0A] dark:text-white placeholder:text-neutral-400 dark:placeholder:text-[#737373] focus:outline-none focus:border-[#FF5500]"
          />
          <select
            value={targetCatId}
            onChange={(e) => setTargetCatId(Number(e.target.value))}
            className="px-3 py-1.5 text-xs rounded-full border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#0B0B0B] text-neutral-700 dark:text-[#D4D4D4] dark:[color-scheme:dark]"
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
            className="px-4 py-1.5 rounded-full bg-[#FF5500] hover:bg-[#FF6B1A] text-white dark:text-black text-xs font-bold flex items-center gap-1 transition"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {rules.length === 0 ? (
            <div className="py-8 text-center text-xs text-neutral-400 dark:text-[#737373]">No custom rules yet.</div>
          ) : (
            rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-[#F8F8FA] dark:bg-[#0B0B0B]/90 border border-neutral-200 dark:border-[#242424] text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={r.is_active}
                    onChange={() => handleToggleRule(r)}
                    className="accent-[#FF5500]"
                  />
                  <span className="font-mono text-[#0A0A0A] dark:text-white truncate">
                    [{r.match_type}] "{r.pattern}"
                  </span>
                  <span className="text-neutral-400 dark:text-[#737373]">→</span>
                  <span className="font-semibold text-[#FF5500] dark:text-[#FF8C38]">
                    {r.target_category_name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono text-neutral-500 dark:text-[#737373] tabular-nums">
                    {r.hit_count} hits
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(r.id)}
                    className="p-1 text-neutral-400 dark:text-[#737373] hover:text-[#FF5500] rounded-full hover:bg-neutral-200 dark:hover:bg-[#1E1E1E] transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </SpotlightCard>
    </section>
  );
};
