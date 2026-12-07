import React from "react";
import { AlertCircle, CheckCircle2, ClipboardCheck, ShieldCheck, SlidersHorizontal } from "lucide-react";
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

  const spentPct =
    summary.total_budget > 0
      ? Math.min((summary.total_spent / summary.total_budget) * 100, 100)
      : 0;
  const rawPct =
    summary.total_budget > 0 ? (summary.total_spent / summary.total_budget) * 100 : 0;
  const elapsedPct = Math.round(summary.month_elapsed_pct * 100);

  const paceColor =
    rawPct >= 100
      ? "bg-rose-500"
      : rawPct > elapsedPct + 10
      ? "bg-amber-500"
      : "bg-emerald-500";

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Safe to Spend Today */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>SAFE TO SPEND TODAY</span>
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
            {formatMoney(summary.safe_to_spend_today, summary.currency)}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.days_remaining > 0
              ? `${summary.days_remaining} days remaining in ${summary.month}`
              : `Period ${summary.month} closed`}
          </p>
        </div>

        {/* Month Spent vs Budget */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>MONTH SPENT VS. BUDGET</span>
            <button
              type="button"
              onClick={onOpenBudgets}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              title="Edit category budgets"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Edit
            </button>
          </div>
          <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
            {formatMoney(summary.total_spent, summary.currency)}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            of {formatMoney(summary.total_budget, summary.currency)} budget ({rawPct.toFixed(0)}%)
          </p>
        </div>

        {/* Needs Review */}
        <button
          type="button"
          onClick={onJumpToReview}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>NEEDS REVIEW</span>
            <ClipboardCheck
              className={`w-4 h-4 ${
                summary.needs_review_count > 0 ? "text-amber-500" : "text-emerald-500"
              }`}
            />
          </div>
          <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
            {summary.needs_review_count}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.needs_review_count > 0
              ? "Click to open 10-second triage deck"
              : "All transactions categorized"}
          </p>
        </button>

        {/* Informational Alerts */}
        <button
          type="button"
          onClick={onJumpToAlerts}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>INFORMATIONAL ALERTS</span>
            {summary.unread_alerts_count > 0 ? (
              <AlertCircle className="w-4 h-4 text-amber-500" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            )}
          </div>
          <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
            {summary.unread_alerts_count}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.unread_alerts_count > 0
              ? "Unread notices from your own history"
              : "No unread notices"}
          </p>
        </button>
      </div>

      {/* Budget Pace Bar with Vertical Elapsed Needle */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
          <div className="flex items-center gap-3">
            <span className="font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Budget Pace
            </span>
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              Income: {formatMoney(summary.total_income, summary.currency)} · Net:{" "}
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
            Month elapsed: <strong>{elapsedPct}%</strong> · Budget used:{" "}
            <strong>{rawPct.toFixed(0)}%</strong>
          </span>
        </div>

        <div className="relative h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-visible">
          <div
            className={`h-full rounded-full transition-all duration-300 ${paceColor}`}
            style={{ width: `${spentPct}%` }}
          />
          {/* Vertical needle marking today's date elapsed percentage */}
          <div
            className="absolute -top-1 -bottom-1 w-0.5 bg-slate-900 dark:bg-white z-10"
            style={{ left: `${Math.min(Math.max(elapsedPct, 0), 100)}%` }}
            title={`Today: ${elapsedPct}% of month elapsed`}
          >
            <div className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white -ml-[3px] -mt-1" />
          </div>
        </div>
      </div>
    </section>
  );
};
