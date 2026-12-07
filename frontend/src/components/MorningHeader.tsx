import React from "react";
import { AlertCircle, CheckCircle2, ClipboardCheck, ShieldCheck, SlidersHorizontal, Wallet } from "lucide-react";
import { formatMoney } from "../api/client";
import type { AnalyticsSummary } from "../types";

interface MorningHeaderProps {
  summary: AnalyticsSummary | null;
  onJumpToReview: () => void;
  onJumpToAlerts: () => void;
  onOpenBudgets: () => void;
}

export const MorningHeader: React.FC<MorningHeaderProps> = ({
  summary,
  onJumpToReview,
  onJumpToAlerts,
  onOpenBudgets,
}) => {
  if (!summary) return null;

  const rawPct =
    summary.total_budget > 0 ? (summary.total_spent / summary.total_budget) * 100 : 0;
  const spentPct = Math.min(rawPct, 100);
  const elapsedPct = Math.round(summary.month_elapsed_pct * 100);

  const paceGradient =
    rawPct >= 100
      ? "from-rose-400 to-pink-500 shadow-[0_0_16px_rgba(244,63,94,0.35)]"
      : rawPct > elapsedPct + 10
      ? "from-amber-400 to-orange-500 shadow-[0_0_16px_rgba(245,158,11,0.35)]"
      : "from-emerald-400 via-teal-400 to-indigo-500 shadow-[0_0_16px_rgba(20,184,166,0.35)]";

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Safe to Spend Today (Emerald-Teal Glow) */}
        <div className="glass-card glass-card-hover relative overflow-hidden p-5">
          <div className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full bg-emerald-400/20 blur-2xl" />
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Safe to Spend Today</span>
            <span className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-400/25">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
            {formatMoney(summary.safe_to_spend_today, summary.currency)}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.days_remaining > 0
              ? `${summary.days_remaining} days left in ${summary.month}`
              : `Period ${summary.month} closed`}
          </p>
        </div>

        {/* 2. Month Spent vs. Budget (Indigo-Violet Glow) */}
        <div className="glass-card glass-card-hover relative overflow-hidden p-5">
          <div className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full bg-indigo-400/20 blur-2xl" />
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Month Spent</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenBudgets}
                className="glass-pill px-2.5 py-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-300 hover:bg-white/90 inline-flex items-center gap-1 transition"
                title="Edit category budgets"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Budgets
              </button>
              <span className="p-2 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-400/25">
                <Wallet className="w-4 h-4" />
              </span>
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
            {formatMoney(summary.total_spent, summary.currency)}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            of {formatMoney(summary.total_budget, summary.currency)} budget ({rawPct.toFixed(0)}%)
          </p>
        </div>

        {/* 3. Needs Review (Warm Amber-Apricot Glow) */}
        <button
          type="button"
          onClick={onJumpToReview}
          className="glass-card glass-card-hover relative overflow-hidden p-5 text-left"
        >
          <div className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full bg-amber-400/20 blur-2xl" />
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Needs Review</span>
            <span className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-400/25">
              <ClipboardCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
            {summary.needs_review_count}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.needs_review_count > 0
              ? "Tap to open 10-second triage deck"
              : "All transactions categorized"}
          </p>
        </button>

        {/* 4. Informational Alerts (Soft Rose-Coral Glow) */}
        <button
          type="button"
          onClick={onJumpToAlerts}
          className="glass-card glass-card-hover relative overflow-hidden p-5 text-left"
        >
          <div className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full bg-rose-400/20 blur-2xl" />
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Informational Alerts</span>
            <span
              className={`p-2 rounded-xl border ${
                summary.unread_alerts_count > 0
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-400/25"
                  : "bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-400/25"
              }`}
            >
              {summary.unread_alerts_count > 0 ? (
                <AlertCircle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
            {summary.unread_alerts_count}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.unread_alerts_count > 0
              ? "Unread notices from your history"
              : "No unread notices"}
          </p>
        </button>
      </div>

      {/* Glowing Budget Pace Bar */}
      <div className="glass-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Budget Pace
            </span>
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              Income: <strong className="text-slate-800 dark:text-slate-200">{formatMoney(summary.total_income, summary.currency)}</strong> · Net:{" "}
              <strong
                className={
                  summary.net_cashflow >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }
              >
                {formatMoney(summary.net_cashflow, summary.currency)}
              </strong>
            </span>
          </div>
          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
            Budget used: <strong className="text-slate-800 dark:text-slate-200">{rawPct.toFixed(0)}%</strong>
          </span>
        </div>

        <div className="relative h-4 w-full rounded-full bg-slate-200/70 dark:bg-slate-800/80 border border-white/80 dark:border-white/10 shadow-inner">
          <div
            className={`h-full rounded-full bg-gradient-to-r transition-all duration-500 ${paceGradient}`}
            style={{ width: `${spentPct}%` }}
          />
          {/* Floating Glass Pill Marker + Vertical Needle */}
          <div
            className="absolute -top-7 bottom-0 flex flex-col items-center z-10 pointer-events-none"
            style={{ left: `${Math.min(Math.max(elapsedPct, 4), 96)}%`, transform: "translateX(-50%)" }}
          >
            <span className="glass-pill px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap tabular-nums shadow-sm">
              Today · {elapsedPct}%
            </span>
            <div className="w-0.5 flex-1 bg-slate-800/80 dark:bg-white/80 mt-0.5 rounded-full" />
          </div>
        </div>
      </div>
    </section>
  );
};
