import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ArrowUpRight, Info, SlidersHorizontal, TrendingUp } from "lucide-react";
import { formatMoney } from "../api/client";
import type { AnalyticsSummary, AnomalyAlert, Category, HeatmapResponse, Transaction } from "../types";
import { CalmAlertsFeed } from "./RulesAndAlertsPanel";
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

const DONUT_PALETTE = ["#EFD395", "#D1D1D1", "#828383", "#4B4A48", "#2B2B2B"];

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
      color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
    }));
  }, [summary]);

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
        {/* Top Row: 2 Signature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* 1. Hero Card — Safe to Spend Today (Smoked Metallic + Champagne Gold) */}
          <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-b from-[#24221D] via-[#171614] to-[#121212] border border-[#EFD395]/25 p-6 flex flex-col justify-between min-h-[235px] shadow-[0_24px_54px_-18px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(239,211,149,0.14)]">
            <div
              className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full blur-3xl"
              style={{
                background: "radial-gradient(circle, rgba(239, 211, 149, 0.18) 0%, transparent 70%)",
              }}
            />

            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A4A4A4]">
                Safe to Spend Today
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#262625] border border-[#434343] text-[#EFD395] text-[11px] font-mono">
                {summary.month}
              </span>
            </div>

            <div className="my-2">
              <div className="text-4xl font-bold tracking-tight tabular-nums text-[#EFD395]">
                {formatMoney(summary.safe_to_spend_today, currency)}
              </div>
              <svg
                viewBox="0 0 280 46"
                className="w-full h-11 mt-2"
                preserveAspectRatio="none"
              >
                <path
                  d="M0,34 C35,28 55,14 95,22 C135,30 165,10 210,18 C240,24 260,12 280,15"
                  fill="none"
                  stroke="#EFD395"
                  strokeOpacity="0.85"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <path
                  d="M0,38 C45,35 80,26 125,29 C170,32 215,20 280,24"
                  fill="none"
                  stroke="#828383"
                  strokeOpacity="0.5"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div className="grid grid-cols-3 pt-3 border-t border-[#2B2B2B] text-xs">
              <div className="pr-2">
                <div className="text-[#777674] text-[10px] uppercase tracking-wider">Budget Used</div>
                <div className="font-semibold text-sm tabular-nums text-[#F5F5F5] mt-0.5">
                  {budgetUsedPct}%
                </div>
              </div>
              <div className="px-3 border-l border-[#2B2B2B]">
                <div className="text-[#777674] text-[10px] uppercase tracking-wider">Days Left</div>
                <div className="font-semibold text-sm tabular-nums text-[#F5F5F5] mt-0.5">
                  {summary.days_remaining}
                </div>
              </div>
              <div className="pl-3 border-l border-[#2B2B2B]">
                <div className="text-[#777674] text-[10px] uppercase tracking-wider">Income</div>
                <div className="font-semibold text-sm tabular-nums text-[#EFD395] mt-0.5 truncate">
                  {formatMoney(summary.total_income, currency)}
                </div>
              </div>
            </div>
          </div>

          {/* 2. Month Spent & Monochrome + Gold Donut Card */}
          <div className="noir-card p-6 flex items-center justify-between gap-4 min-h-[235px]">
            <div className="flex flex-col justify-between h-full space-y-4">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#777674]">
                  Month Spent
                </span>
                <div className="mt-1.5 text-3xl font-bold tracking-tight tabular-nums text-[#F5F5F5]">
                  {formatMoney(summary.total_spent, currency)}
                </div>
                <p className="mt-1 text-xs text-[#A4A4A4] tabular-nums">
                  of {formatMoney(summary.total_budget, currency)} budget
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenBudgets}
                  className="px-3.5 py-1.5 rounded-full bg-[#141414] border border-[#EFD395]/35 hover:border-[#EFD395] text-[#EFD395] text-xs font-medium inline-flex items-center gap-1.5 transition"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Edit Budgets
                </button>
                <span className="px-2.5 py-1 rounded-full bg-[#262625] border border-[#2B2B2B] text-[11px] font-medium tabular-nums text-[#D1D1D1]">
                  Net{" "}
                  <strong className={summary.net_cashflow >= 0 ? "text-[#EFD395]" : "text-[#A4A4A4]"}>
                    {formatMoney(summary.net_cashflow, currency)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="w-36 h-36 shrink-0">
              {ringData.length === 0 ? (
                <div className="w-full h-full rounded-full border-[12px] border-[#262625] flex items-center justify-center text-[10px] text-[#777674]">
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
                        backgroundColor: "rgba(20, 20, 20, 0.95)",
                        border: "1px solid #434343",
                        borderRadius: "14px",
                        color: "#F5F5F5",
                        fontSize: "11px",
                      }}
                      itemStyle={{ color: "#EFD395" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Middle Strip: Editorial Underline Sub-Tabs */}
        <div className="noir-card p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-6 border-b border-[#262625] pb-2">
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
                  className={`relative pb-2 text-xs sm:text-sm font-medium transition-colors ${
                    active ? "text-[#F5F5F5]" : "text-[#777674] hover:text-[#D1D1D1]"
                  }`}
                >
                  {t.label}
                  {active && (
                    <motion.span
                      layoutId="overview-subtab"
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                      className="absolute left-0 right-0 -bottom-[9px] h-[2px] bg-[#EFD395] rounded-full"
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
                  className="rounded-2xl bg-[#141414]/90 border border-[#262625] hover:border-[#434343] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[#F5F5F5] truncate">
                        {tx.clean_merchant}
                      </span>
                      <span className="text-[11px] text-[#777674] tabular-nums">{tx.tx_date}</span>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#262625] border border-[#333332] text-[#EFD395]">
                        {tx.category_name ?? "Uncategorized"}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#828383] mt-0.5 flex items-center gap-1 truncate">
                      <Info className="w-3 h-3 shrink-0" />
                      <span className="truncate">{tx.explanation}</span>
                    </div>
                  </div>
                  <div
                    className={`text-sm font-semibold tabular-nums ${
                      tx.direction === "credit" ? "text-[#EFD395]" : "text-[#F5F5F5]"
                    }`}
                  >
                    {tx.direction === "credit" ? "+" : "-"}
                    {formatMoney(tx.amount, currency)}
                  </div>
                </div>
              ))}
              {transactions.length === 0 && (
                <div className="py-8 text-center text-xs text-[#777674]">
                  No transactions yet — click the Sparkles icon in the left rail to load 6-month demo data.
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

      {/* RIGHT INSIGHT RAIL (3 noir-card widgets) */}
      <aside className="space-y-5">
        {/* 1. Budget Pace Widget */}
        <div className="noir-card p-5 space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#262625] border border-[#434343] text-[#EFD395] font-bold text-sm flex items-center justify-center tabular-nums shrink-0">
              {budgetUsedPct}%
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F5F5F5]">Budget Pace</h3>
              <p className="text-xs text-[#A4A4A4] tabular-nums">
                Today · {elapsedPct}% of month elapsed
              </p>
            </div>
          </div>

          <div className="relative h-2.5 w-full rounded-full bg-[#2B2B2B] overflow-visible">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#A4A4A4] to-[#EFD395] transition-all duration-500"
              style={{ width: `${Math.min(budgetUsedPct, 100)}%` }}
            />
            <div
              className="absolute -top-1 -bottom-1 w-0.5 bg-[#FFFFFF] rounded-full shadow-[0_0_6px_#FFFFFF]"
              style={{ left: `${Math.min(Math.max(elapsedPct, 3), 97)}%` }}
              title={`Today: ${elapsedPct}%`}
            />
          </div>
        </div>

        {/* 2. Daily Spend Bars (Black Suede normal, Champagne Gold peak) */}
        <div className="noir-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#F5F5F5]">Daily Spend Bars</h3>
              <p className="text-xs text-[#A4A4A4]">Last 7 active days</p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#EFD395]" />
          </div>

          <div className="relative h-32 flex items-end justify-between gap-2 pt-4">
            <svg
              viewBox="0 0 210 60"
              className="pointer-events-none absolute inset-x-0 top-3 h-16 w-full opacity-45"
              preserveAspectRatio="none"
            >
              <path
                d="M10,40 Q60,18 110,32 T200,22"
                fill="none"
                stroke="#777674"
                strokeWidth="1.2"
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
                      ? "bg-[#EFD395] shadow-[0_0_18px_rgba(239,211,149,0.45)]"
                      : "bg-[#434343]"
                  }`}
                  style={{ height: `${d.pct}%` }}
                />
                <span className="text-[10px] font-medium text-[#777674]">{d.label}</span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#262625] flex items-center justify-between text-xs">
            <span className="text-[#A4A4A4]">
              Peak: <strong className="text-[#F5F5F5] tabular-nums">{formatMoney(peakDayAmount, currency)}</strong>
            </span>
            <span className="text-[#A4A4A4] tabular-nums">
              Review: <strong className="text-[#EFD395]">{needsReviewQueue.length}</strong>
            </span>
          </div>
        </div>

        {/* 3. Quick Trim Projection Widget */}
        <button
          type="button"
          onClick={onOpenAnalytics}
          className="noir-card noir-card-hover w-full p-5 text-left space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="px-3 py-2 rounded-2xl bg-[#262625] border border-[#434343] text-[#EFD395] font-bold text-xs tabular-nums">
                +15%
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#F5F5F5]">
                  Quick Trim Projection
                </h3>
                <p className="text-xs text-[#A4A4A4] tabular-nums">
                  Save {formatMoney(quickTrimMonthly, currency)}/mo
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#777674]" />
          </div>

          <div className="h-2 w-full rounded-full bg-[#2B2B2B] overflow-hidden">
            <div className="h-full w-3/5 rounded-full bg-[#EFD395]" />
          </div>
        </button>
      </aside>
    </div>
  );
};
