import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Repeat, Sliders, Sparkles } from "lucide-react";
import { formatMoney } from "../api/client";
import type {
  AnalyticsSummary,
  HeatmapResponse,
  RecurringBillsResponse,
  TrendsResponse,
} from "../types";

interface AnalyticsSectionProps {
  summary: AnalyticsSummary | null;
  trends: TrendsResponse | null;
  heatmap: HeatmapResponse | null;
  recurring: RecurringBillsResponse | null;
  selectedCategoryId: number | null;
  onSelectCategory: (catId: number | null) => void;
}

const JADE_BAR_PALETTE = ["#0D9488", "#0C1B18", "#D97706", "#0284C7", "#849B91"];

const FrostedTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ name?: string; value?: number }>;
  label?: string;
  currency: string;
}> = ({ active, payload, label, currency }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-[#FBFCFB]/95 dark:bg-slate-900/95 backdrop-blur-xl border border-[#C7D3CC]/70 dark:border-white/10 shadow-xl rounded-2xl px-3.5 py-2.5 text-xs space-y-1 text-[#0C1B18] dark:text-white">
      {label && <div className="font-bold">{label}</div>}
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 tabular-nums">
          <span className="text-[#5C6F68]">{entry.name ?? "Amount"}</span>
          <span className="font-bold">{formatMoney(Number(entry.value ?? 0), currency)}</span>
        </div>
      ))}
    </div>
  );
};

export const AnalyticsSection: React.FC<AnalyticsSectionProps> = ({
  summary,
  trends,
  heatmap,
  recurring,
  selectedCategoryId,
  onSelectCategory,
}) => {
  const [trimPcts, setTrimPcts] = useState<Record<number, number>>({});

  const top3Discretionary = useMemo(() => {
    if (!summary) return [];
    const strict = summary.categories.filter(
      (c) =>
        c.spent > 0 &&
        c.slug !== "uncategorized" &&
        c.slug !== "housing" &&
        c.slug !== "income" &&
        c.slug !== "utilities"
    );
    const list =
      strict.length > 0
        ? strict
        : summary.categories.filter(
            (c) =>
              c.spent > 0 &&
              c.slug !== "uncategorized" &&
              c.slug !== "housing" &&
              c.slug !== "income"
          );
    return list.slice(0, 3);
  }, [summary]);

  const projectedMonthlySavings = useMemo(() => {
    return top3Discretionary.reduce((acc, c) => {
      const pct = trimPcts[c.category_id] ?? 15;
      return acc + (c.spent * pct) / 100;
    }, 0);
  }, [top3Discretionary, trimPcts]);

  if (!summary) return null;

  const currency = summary.currency;
  const curSymbol = currency === "INR" ? "₹" : currency === "USD" ? "$" : currency === "EUR" ? "€" : "";
  const formatCompact = (val: number) =>
    val >= 1000 ? `${curSymbol}${Math.round(val / 1000)}k` : `${curSymbol}${val}`;

  const catData = summary.categories.filter((c) => c.spent > 0);

  const firstDayOffset = useMemo(() => {
    if (!heatmap?.days?.length) return 0;
    const d = new Date(`${heatmap.days[0].date}T00:00:00`);
    const jsDay = d.getDay();
    return (jsDay + 6) % 7;
  }, [heatmap]);

  const intensityClass = (lvl: number) => {
    switch (lvl) {
      case 4:
        return "bg-[#0C1B18] text-white shadow-sm";
      case 3:
        return "bg-[#D97706] text-white";
      case 2:
        return "bg-[#5BB5A2] text-white";
      case 1:
        return "bg-[#BFE3D6] text-[#0C1B18]";
      default:
        return "bg-[#E6ECE8] dark:bg-slate-800/60 text-[#5C6F68]";
    }
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Category Breakdown */}
      <div className="warm-card p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white">
              Category Breakdown
            </h3>
            <p className="text-xs text-[#5C6F68]">
              Click any bar to filter & jump to Ledger
            </p>
          </div>
          {selectedCategoryId !== null && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="px-3 py-1 rounded-full bg-[#0C1B18] text-white text-xs font-semibold"
            >
              Clear filter
            </button>
          )}
        </div>
        <div className="h-64">
          {catData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[#5C6F68]">
              No spending recorded for {summary.month}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={catData} layout="vertical" margin={{ left: 8, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#C7D3CC" opacity={0.45} />
                <XAxis
                  type="number"
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 11, fill: "#5C6F68" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={122}
                  tick={{ fontSize: 11, fill: "#0C1B18" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<FrostedTooltip currency={currency} />} cursor={{ fill: "rgba(13,148,136,0.06)" }} />
                <Bar
                  dataKey="spent"
                  name="Spent"
                  radius={[0, 10, 10, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    const cid = entry?.category_id;
                    if (typeof cid === "number") {
                      onSelectCategory(selectedCategoryId === cid ? null : cid);
                    }
                  }}
                >
                  {catData.map((entry, idx) => (
                    <Cell
                      key={entry.category_id}
                      fill={JADE_BAR_PALETTE[idx % JADE_BAR_PALETTE.length]}
                      opacity={
                        selectedCategoryId === null || selectedCategoryId === entry.category_id
                          ? 1
                          : 0.35
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* 2. 6-Month Spending vs. Income Trend */}
      <div className="warm-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white">
              6-Month Spending vs. Income Trend
            </h3>
            <p className="text-xs text-[#5C6F68]">
              Historical monthly totals from your local ledger
            </p>
          </div>
          <div className="warm-pill flex items-center gap-3 px-3 py-1 text-[11px] font-semibold text-[#0C1B18] dark:text-slate-200">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#0D9488]" />
              Income
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#0C1B18] dark:bg-[#10B981]" />
              Spending
            </span>
          </div>
        </div>

        <div className="h-64">
          {!trends || trends.months.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[#5C6F68]">
              No trend data yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends.months} margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="jadeIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="forestSpentGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0C1B18" stopOpacity={0.20} />
                    <stop offset="95%" stopColor="#0C1B18" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#C7D3CC" opacity={0.45} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#5C6F68" }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 11, fill: "#5C6F68" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<FrostedTooltip currency={currency} />} />
                <Area
                  type="monotone"
                  dataKey="total_income"
                  name="Income"
                  stroke="#0D9488"
                  fill="url(#jadeIncomeGrad)"
                  strokeWidth={2.5}
                />
                <Area
                  type="monotone"
                  dataKey="total_spent"
                  name="Spent"
                  stroke="#0C1B18"
                  fill="url(#forestSpentGrad)"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* 3. Weekday-Aligned Daily Spending Heatmap */}
      <div className="warm-card p-6">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white">
              Daily Spending Intensity ({summary.month})
            </h3>
            <p className="text-xs text-[#5C6F68] tabular-nums">
              Peak day: {formatMoney(heatmap?.max_daily_spend ?? 0, currency)}
            </p>
          </div>
          <div className="flex items-center gap-1 text-[10px] text-[#5C6F68]">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((lvl) => (
              <span key={lvl} className={`w-3 h-3 rounded-md ${intensityClass(lvl)}`} />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 mb-1.5 text-[10px] font-bold text-[#5C6F68] text-center uppercase">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((wd) => (
            <div key={wd}>{wd}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstDayOffset }).map((_, idx) => (
            <div key={`pad-${idx}`} />
          ))}
          {heatmap?.days.map((d) => (
            <div
              key={d.date}
              title={`${d.date}: ${formatMoney(d.amount, currency)} (${d.tx_count} tx)`}
              className={`rounded-xl p-1.5 text-center text-xs tabular-nums transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md ${intensityClass(
                d.intensity
              )}`}
            >
              <div className="font-bold">{d.day}</div>
              <div className="text-[10px] opacity-85 truncate">
                {d.amount > 0 ? Math.round(d.amount) : "—"}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Category Trim "What-If" Simulator */}
      <div className="warm-card p-6 flex flex-col justify-between">
        <div>
          <div className="mb-4">
            <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-[#0D9488]" />
              Category Trim “What-If” Simulator
            </h3>
            <p className="text-xs text-[#5C6F68]">
              Pure arithmetic projection on your top 3 discretionary categories
            </p>
          </div>

          {top3Discretionary.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#5C6F68]">
              Log transactions to simulate category trims
            </div>
          ) : (
            <div className="space-y-4">
              {top3Discretionary.map((c) => {
                const pct = trimPcts[c.category_id] ?? 15;
                const saved = (c.spent * pct) / 100;
                const fillPct = (pct / 50) * 100;
                return (
                  <div key={c.category_id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#0C1B18] dark:text-slate-100">
                        {c.name}{" "}
                        <span className="text-[#5C6F68] font-normal tabular-nums">
                          ({formatMoney(c.spent, currency)})
                        </span>
                      </span>
                      <span className="tabular-nums font-bold text-[#0F766E] dark:text-emerald-400">
                        -{pct}% = {formatMoney(saved, currency)}/mo
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={5}
                      value={pct}
                      onChange={(e) =>
                        setTrimPcts((prev) => ({
                          ...prev,
                          [c.category_id]: Number(e.target.value),
                        }))
                      }
                      style={{
                        background: `linear-gradient(90deg, #0D9488 0%, #10B981 ${fillPct}%, #E6ECE8 ${fillPct}%)`,
                      }}
                      className="w-full warm-slider"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 p-4 rounded-2xl bg-[#DFF3EC]/85 dark:bg-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#0F766E]" />
            <span className="text-[#0C1B18] dark:text-slate-300 font-medium">Projected Monthly Trim:</span>{" "}
            <strong className="text-sm tabular-nums text-[#0F766E] dark:text-emerald-300">
              {formatMoney(projectedMonthlySavings, currency)}
            </strong>
          </div>
          <div>
            <span className="text-[#5C6F68]">Annualized:</span>{" "}
            <strong className="text-sm tabular-nums text-[#0C1B18] dark:text-white">
              {formatMoney(projectedMonthlySavings * 12, currency)}
            </strong>
          </div>
        </div>
      </div>

      {/* 5. Recurring Bills & Subscriptions */}
      <div className="warm-card p-6 lg:col-span-2 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white flex items-center gap-1.5">
              <Repeat className="w-4 h-4 text-[#0D9488]" />
              Detected Recurring Bills & Subscriptions
            </h3>
            <p className="text-xs text-[#5C6F68]">
              Auto-detected ~25–35 day cadence with ≤ 5% variance (suppressed from spend-spike alerts)
            </p>
          </div>
          <div className="px-3.5 py-1.5 rounded-full bg-[#DFF3EC] text-[#0F766E] text-xs font-bold tabular-nums">
            Fixed Monthly Commitment: {formatMoney(recurring?.monthly_commitment_total ?? 0, currency)}
          </div>
        </div>

        {!recurring || recurring.items.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#5C6F68]">
            No recurring monthly bills detected yet (requires ≥ 2 monthly occurrences).
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {recurring.items.map((item) => (
              <div
                key={item.merchant}
                className="rounded-2xl bg-white/85 dark:bg-slate-950/40 p-4 shadow-sm flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[#0C1B18] dark:text-white truncate">
                    {item.merchant}
                  </div>
                  <div className="text-[11px] text-[#5C6F68] mt-0.5">
                    {item.category_name} · Every ~{item.cadence_days}d
                  </div>
                  <div className="text-[11px] text-[#0F766E] mt-0.5 tabular-nums">
                    Next: {item.next_expected_date}
                  </div>
                </div>
                <div className="text-sm font-extrabold tabular-nums text-[#0C1B18] dark:text-white shrink-0">
                  {formatMoney(item.avg_amount, currency)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
