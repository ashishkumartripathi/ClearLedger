import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ArrowUpRight, Info, SlidersHorizontal, TrendingUp } from "lucide-react";
import { formatMoney } from "../api/client";
import type { AnalyticsSummary, Category, HeatmapResponse, Transaction } from "../types";
import { CalmAlertsFeed } from "./RulesAndAlertsPanel";
import type { AnomalyAlert } from "../types";
import { TriageDeck } from "./TriageDeck";

interface OverviewBentoProps {
  summary: AnalyticsSummary | null;
  heatmap: HeatmapResponse | null;
  transactions: Transaction[];
  categories: Category[];
  alerts: AnomalyAlert[];
  onOpenBudgets: () => void;
  onTriaged: () => void;
  onRefreshAlerts: () => void;
  onOpenAnalytics: () => void;
}

type SubTab = "review" | "recent" | "alerts";

const RING_PALETTE = ["#111322", "#E85A4F", "#E98074", "#D8C3A5", "#F59E0B"];

export const OverviewBento: React.FC<OverviewBentoProps> = ({
  summary,
  heatmap,
  transactions,
  categories,
  alerts,
  onOpenBudgets,
  onTriaged,
  onRefreshAlerts,
  onOpenAnalytics,
}) => {
  const needsReviewQueue = transactions.filter((t) => t.needs_review);
  const unreadAlerts = alerts.filter((a) => a.status === "unread");

  const [subTab, setSubTab] = useState<SubTab>(
    needsReviewQueue.length > 0 ? "review" : "recent"
  );

  const currency = summary?.currency ?? "INR";

  const ringData = useMemo(() => {
    if (!summary) return [];
    const top = summary.categories.filter((c) => c.spent > 0).slice(0, 5);
    return top.map((c, idx) => ({
      name: c.name,
      value: c.spent,
      color: RING_PALETTE[idx % RING_PALETTE.length],
    }));
  }, [summary]);

  // Last 7 active days for Right Rail Daily Spend Bars
  const last7Days = useMemo(() => {
    if (!heatmap?.days?.length) return [];
    const nonZero = heatmap.days.filter((d) => d.amount > 0);
    const slice = nonZero.length >= 7 ? nonZero.slice(-7) : heatmap.days.slice(-7);
    const maxVal = Math.max(...slice.map((d) => d.amount), 1);
    return slice.map((d) => {
      const dt = new Date(`${d.date}T00:00:00`);
      const label = ["S", "M", "T", "W", "T", "F", "S"][dt.getDay()];
      return {
        ...d,
        label,
        pct: Math.max(Math.round((d.amount / maxVal) * 100), d.amount > 0 ? 18 : 8),
        isPeak: d.amount === maxVal && d.amount > 0,
      };
    });
  }, [heatmap]);

  const peakDayAmount = useMemo(() => {
    if (!last7Days.length) return 0;
    return Math.max(...last7Days.map((d) => d.amount), 0);
  }, [last7Days]);

  // Quick Trim Projection (15% on top 3 discretionary)
  const quickTrimMonthly = useMemo(() => {
    if (!summary) return 0;
    const disc = summary.categories
      .filter((c) => c.spent > 0 && c.slug !== "housing" && c.slug !== "income" && c.slug !== "utilities")
      .slice(0, 3);
    return disc.reduce((acc, c) => acc + c.spent * 0.15, 0);
  }, [summary]);

  if (!summary) return null;

  const budgetUsedPct =
    summary.total_budget > 0
      ? Math.round((summary.total_spent / summary.total_budget) * 100)
      : 0;
  const elapsedPct = Math.round(summary.month_elapsed_pct * 100);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6 items-start">
      {/* LEFT PRIMARY COLUMN */}
      <div className="space-y-6 min-w-0">
        {/* Top Row: 2 Equal Signature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* 1. Coral-Rose Hero Card — Safe to Spend Today */}
          <div className="coral-hero-card p-6 flex flex-col justify-between min-h-[235px] relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/85">
                Safe to Spend Today
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold backdrop-blur-md">
                {summary.month}
              </span>
            </div>

            <div className="my-2">
              <div className="text-4xl font-extrabold tracking-tight tabular-nums text-white">
                {formatMoney(summary.safe_to_spend_today, currency)}
              </div>
              {/* Delicate Multi-Line SVG Sparkline Wave */}
              <svg
                viewBox="0 0 280 46"
                className="w-full h-11 mt-2 opacity-90"
                preserveAspectRatio="none"
              >
                <path
                  d="M0,34 C35,28 55,14 95,22 C135,30 165,10 210,18 C240,24 260,12 280,15"
                  fill="none"
                  stroke="rgba(255,255,255,0.85)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M0,38 C45,35 80,26 125,29 C170,32 215,20 280,24"
                  fill="none"
                  stroke="rgba(255,255,255,0.38)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            {/* Bottom 3-Column Mini-Breakdown with Hairline Dividers */}
            <div className="grid grid-cols-3 pt-3 border-t border-white/25 text-xs">
              <div className="pr-2">
                <div className="text-white/75 text-[10px] uppercase tracking-wider">Budget Used</div>
                <div className="font-bold text-sm tabular-nums mt-0.5">{budgetUsedPct}%</div>
              </div>
              <div className="px-3 border-l border-white/25">
                <div className="text-white/75 text-[10px] uppercase tracking-wider">Days Left</div>
                <div className="font-bold text-sm tabular-nums mt-0.5">{summary.days_remaining}</div>
              </div>
              <div className="pl-3 border-l border-white/25">
                <div className="text-white/75 text-[10px] uppercase tracking-wider">Income</div>
                <div className="font-bold text-sm tabular-nums mt-0.5 truncate">
                  {formatMoney(summary.total_income, currency)}
                </div>
              </div>
            </div>
          </div>

          {/* 2. Warm Card — Month Spent & Category Ring */}
          <div className="warm-card p-6 flex items-center justify-between gap-4 min-h-[235px]">
            <div className="flex flex-col justify-between h-full space-y-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#8E8D8A]">
                  Month Spent
                </span>
                <div className="mt-1.5 text-3xl font-extrabold tracking-tight tabular-nums text-[#111322] dark:text-white">
                  {formatMoney(summary.total_spent, currency)}
                </div>
                <p className="mt-1 text-xs text-[#8E8D8A] tabular-nums">
                  of {formatMoney(summary.total_budget, currency)} budget
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenBudgets}
                  className="px-3.5 py-1.5 rounded-full bg-[#111322] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#F06D5B]" />
                  Edit Budgets
                </button>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums ${
                    summary.net_cashflow >= 0
                      ? "bg-[#10B981]/15 text-[#047857] dark:text-emerald-300"
                      : "bg-[#FCE6E2] text-[#E85A4F]"
                  }`}
                >
                  Net {formatMoney(summary.net_cashflow, currency)}
                </span>
              </div>
            </div>

            {/* Thick Segmented Donut Ring */}
            <div className="w-36 h-36 shrink-0">
              {ringData.length === 0 ? (
                <div className="w-full h-full rounded-full border-[12px] border-[#EAE7DC] flex items-center justify-center text-[10px] text-[#8E8D8A]">
                  No data
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={ringData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={38}
                      outerRadius={60}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {ringData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v: number) => formatMoney(v, currency)}
                      contentStyle={{
                        borderRadius: "14px",
                        border: "1px solid #EAE7DC",
                        fontSize: "11px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Middle Strip: Clean Inline Sub-Tabs */}
        <div className="warm-card p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-6 border-b border-[#EAE7DC] dark:border-white/10 pb-2">
            {(
              [
                { id: "review", label: `Needs Review (${needsReviewQueue.length})` },
                { id: "recent", label: "Recent Activity" },
                { id: "alerts", label: `Calm Alerts (${unreadAlerts.length})` },
              ] as const
            ).map((t) => {
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`relative pb-2 text-xs sm:text-sm font-semibold transition-colors ${
                    active
                      ? "text-[#111322] dark:text-white"
                      : "text-[#8E8D8A] hover:text-[#111322] dark:hover:text-slate-200"
                  }`}
                >
                  {t.label}
                  {active && (
                    <motion.span
                      layoutId="overview-subtab"
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                      className="absolute left-0 right-0 -bottom-[9px] h-[2px] bg-[#111322] dark:bg-white rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {subTab === "review" && (
            <TriageDeck
              transactions={transactions}
              categories={categories}
              currency={currency}
              onTriaged={onTriaged}
            />
          )}

          {subTab === "recent" && (
            <div className="space-y-2.5">
              {transactions.slice(0, 8).map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-2xl bg-white/90 dark:bg-slate-900/80 px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[#111322] dark:text-slate-100 truncate">
                        {tx.clean_merchant}
                      </span>
                      <span className="text-[11px] text-[#8E8D8A] tabular-nums">{tx.tx_date}</span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FCE6E2] text-[#E85A4F]">
                        {tx.category_name ?? "Uncategorized"}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#8E8D8A] mt-0.5 flex items-center gap-1 truncate">
                      <Info className="w-3 h-3 shrink-0" />
                      <span className="truncate">{tx.explanation}</span>
                    </div>
                  </div>
                  <div
                    className={`text-sm font-extrabold tabular-nums ${
                      tx.direction === "credit"
                        ? "text-[#10B981]"
                        : "text-[#111322] dark:text-slate-100"
                    }`}
                  >
                    {tx.direction === "credit" ? "+" : "-"}
                    {formatMoney(tx.amount, currency)}
                  </div>
                </div>
              ))}
              {transactions.length === 0 && (
                <div className="py-8 text-center text-xs text-[#8E8D8A]">
                  No transactions yet — click the Sparkles icon in the left rail to load 90-day demo data.
                </div>
              )}
            </div>
          )}

          {subTab === "alerts" && (
            <CalmAlertsFeed
              alerts={alerts}
              currency={currency}
              onRefresh={onRefreshAlerts}
              limit={5}
              title="Calm Alerts"
            />
          )}
        </div>
      </div>

      {/* RIGHT INSIGHT RAIL (340px vertical stack of 3 warm-card widgets) */}
      <aside className="space-y-5">
        {/* 1. Budget Pace Widget */}
        <div className="warm-card p-5 space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FCE6E2] text-[#E85A4F] font-extrabold text-sm flex items-center justify-center tabular-nums shrink-0">
              {budgetUsedPct}%
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#111322] dark:text-white">Budget Pace</h3>
              <p className="text-xs text-[#8E8D8A] tabular-nums">
                Today · {elapsedPct}% of month elapsed
              </p>
            </div>
          </div>

          <div className="relative h-3 w-full rounded-full bg-[#EAE7DC] dark:bg-slate-800 overflow-visible">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F06D5B] via-[#E85A4F] to-[#EC4899] transition-all duration-500"
              style={{ width: `${Math.min(budgetUsedPct, 100)}%` }}
            />
            <div
              className="absolute -top-1 -bottom-1 w-0.5 bg-[#111322] dark:bg-white rounded-full"
              style={{ left: `${Math.min(Math.max(elapsedPct, 3), 97)}%` }}
              title={`Today: ${elapsedPct}%`}
            />
          </div>
        </div>

        {/* 2. Daily Spend Bars (Last 7 Active Days) */}
        <div className="warm-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#111322] dark:text-white">
                Daily Spend Bars
              </h3>
              <p className="text-xs text-[#8E8D8A]">Last 7 active days</p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#E85A4F]" />
          </div>

          <div className="relative h-32 flex items-end justify-between gap-2 pt-4">
            {/* Subtle hairline average curve */}
            <svg
              viewBox="0 0 210 60"
              className="pointer-events-none absolute inset-x-0 top-3 h-16 w-full opacity-40"
              preserveAspectRatio="none"
            >
              <path
                d="M10,40 Q60,18 110,32 T200,22"
                fill="none"
                stroke="#111322"
                strokeWidth="1.4"
                strokeDasharray="3 3"
              />
            </svg>

            {last7Days.map((d) => (
              <div
                key={d.date}
                title={`${d.date}: ${formatMoney(d.amount, currency)}`}
                className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
              >
                <div
                  className={`w-full max-w-[22px] rounded-full transition-all duration-300 ${
                    d.isPeak
                      ? "bg-gradient-to-t from-[#E85A4F] to-[#EC4899] shadow-[0_6px_16px_-4px_rgba(232,90,79,0.55)]"
                      : "bg-[#D8C3A5]/80 dark:bg-slate-700"
                  }`}
                  style={{ height: `${d.pct}%` }}
                />
                <span className="text-[10px] font-semibold text-[#8E8D8A]">{d.label}</span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#EAE7DC] dark:border-white/10 flex items-center justify-between text-xs">
            <span className="text-[#8E8D8A]">
              Peak: <strong className="text-[#111322] dark:text-white tabular-nums">{formatMoney(peakDayAmount, currency)}</strong>
            </span>
            <span className="text-[#8E8D8A] tabular-nums">
              Review: <strong className="text-[#E85A4F]">{needsReviewQueue.length}</strong>
            </span>
          </div>
        </div>

        {/* 3. Quick Trim Projection Widget */}
        <button
          type="button"
          onClick={onOpenAnalytics}
          className="warm-card warm-card-hover w-full p-5 text-left space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="px-3 py-2 rounded-2xl bg-[#FCE6E2] text-[#E85A4F] font-extrabold text-xs tabular-nums">
                +15%
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#111322] dark:text-white">
                  Quick Trim Projection
                </h3>
                <p className="text-xs text-[#8E8D8A] tabular-nums">
                  Save {formatMoney(quickTrimMonthly, currency)}/mo
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#8E8D8A]" />
          </div>

          <div className="h-2.5 w-full rounded-full bg-[#EAE7DC] dark:bg-slate-800 overflow-hidden">
            <div className="h-full w-3/5 rounded-full bg-[#111322] dark:bg-white" />
          </div>
        </button>
      </aside>
    </div>
  );
};
