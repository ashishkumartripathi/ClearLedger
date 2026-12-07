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

const NOIR_BAR_PALETTE = ["#EFD395", "#D1D1D1", "#A4A4A4", "#777674", "#4B4A48"];

const NoirTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ name?: string; value?: number }>;
  label?: string;
  currency: string;
}> = ({ active, payload, label, currency }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-[#141414]/95 backdrop-blur-xl border border-[#434343] shadow-2xl rounded-2xl px-3.5 py-2.5 text-xs space-y-1 text-[#F5F5F5]">
      {label && <div className="font-semibold text-[#F5F5F5]">{label}</div>}
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 tabular-nums">
          <span className="text-[#A4A4A4]">{entry.name ?? "Amount"}</span>
          <span className="font-semibold text-[#EFD395]">
            {formatMoney(Number(entry.value ?? 0), currency)}
          </span>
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
        return "bg-[#EFD395] text-[#131313] font-bold shadow-[0_0_16px_rgba(239,211,149,0.35)]";
      case 3:
        return "bg-[#828383] text-[#F5F5F5]";
      case 2:
        return "bg-[#4B4A48] text-[#F5F5F5]";
      case 1:
        return "bg-[#2B2B2B] text-[#D1D1D1]";
      default:
        return "bg-[#1B1B1A] text-[#777674]";
    }
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Category Breakdown */}
      <div className="noir-card p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5]">Category Breakdown</h3>
            <p className="text-xs text-[#A4A4A4]">
              Click any bar to filter & jump to Ledger
            </p>
          </div>
          {selectedCategoryId !== null && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="px-3 py-1 rounded-full bg-[#EFD395] text-[#131313] text-xs font-semibold"
            >
              Clear filter
            </button>
          )}
        </div>
        <div className="h-64">
          {catData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[#777674]">
              No spending recorded for {summary.month}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={catData} layout="vertical" margin={{ left: 8, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262625" />
                <XAxis
                  type="number"
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 11, fill: "#828383" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={122}
                  tick={{ fontSize: 11, fill: "#D1D1D1" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<NoirTooltip currency={currency} />} cursor={{ fill: "rgba(239,211,149,0.06)" }} />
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
                      fill={NOIR_BAR_PALETTE[idx % NOIR_BAR_PALETTE.length]}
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
      <div className="noir-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5]">
              6-Month Spending vs. Income Trend
            </h3>
            <p className="text-xs text-[#A4A4A4]">
              Historical monthly totals from your local ledger
            </p>
          </div>
          <div className="noir-well flex items-center gap-3 px-3 py-1 text-[11px] font-medium text-[#D1D1D1]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#EFD395]" />
              Income
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#D1D1D1]" />
              Spending
            </span>
          </div>
        </div>

        <div className="h-64">
          {!trends || trends.months.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[#777674]">
              No trend data yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends.months} margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="noirGoldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EFD395" stopOpacity={0.34} />
                    <stop offset="95%" stopColor="#EFD395" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="noirSilverGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#D1D1D1" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#D1D1D1" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#262625" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#828383" }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 11, fill: "#828383" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<NoirTooltip currency={currency} />} />
                <Area
                  type="monotone"
                  dataKey="total_income"
                  name="Income"
                  stroke="#EFD395"
                  fill="url(#noirGoldGrad)"
                  strokeWidth={2.2}
                />
                <Area
                  type="monotone"
                  dataKey="total_spent"
                  name="Spent"
                  stroke="#D1D1D1"
                  fill="url(#noirSilverGrad)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* 3. Weekday-Aligned Daily Spending Heatmap */}
      <div className="noir-card p-6">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5]">
              Daily Spending Intensity ({summary.month})
            </h3>
            <p className="text-xs text-[#A4A4A4] tabular-nums">
              Peak day:{" "}
              <span className="text-[#EFD395] font-semibold">
                {formatMoney(heatmap?.max_daily_spend ?? 0, currency)}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-1 text-[10px] text-[#777674]">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((lvl) => (
              <span key={lvl} className={`w-3 h-3 rounded-md ${intensityClass(lvl)}`} />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 mb-1.5 text-[10px] font-semibold text-[#777674] text-center uppercase">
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
              className={`rounded-xl p-1.5 text-center text-xs tabular-nums transition-transform duration-200 hover:-translate-y-0.5 ${intensityClass(
                d.intensity
              )}`}
            >
              <div className="font-semibold">{d.day}</div>
              <div className="text-[10px] opacity-85 truncate">
                {d.amount > 0 ? Math.round(d.amount) : "—"}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Category Trim "What-If" Simulator */}
      <div className="noir-card p-6 flex flex-col justify-between">
        <div>
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[#F5F5F5] flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-[#EFD395]" />
              Category Trim “What-If” Simulator
            </h3>
            <p className="text-xs text-[#A4A4A4]">
              Pure arithmetic projection on your top 3 discretionary categories
            </p>
          </div>

          {top3Discretionary.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#777674]">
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
                      <span className="font-medium text-[#F5F5F5]">
                        {c.name}{" "}
                        <span className="text-[#828383] font-normal tabular-nums">
                          ({formatMoney(c.spent, currency)})
                        </span>
                      </span>
                      <span className="tabular-nums font-semibold text-[#EFD395]">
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
                        background: `linear-gradient(90deg, #EFD395 0%, #EFD395 ${fillPct}%, #2B2B2B ${fillPct}%)`,
                      }}
                      className="w-full noir-slider"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 p-4 rounded-2xl bg-[#262625] border border-[#434343] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#EFD395]" />
            <span className="text-[#D1D1D1]">Projected Monthly Trim:</span>{" "}
            <strong className="text-sm tabular-nums text-[#EFD395]">
              {formatMoney(projectedMonthlySavings, currency)}
            </strong>
          </div>
          <div>
            <span className="text-[#A4A4A4]">Annualized:</span>{" "}
            <strong className="text-sm tabular-nums text-[#F5F5F5]">
              {formatMoney(projectedMonthlySavings * 12, currency)}
            </strong>
          </div>
        </div>
      </div>

      {/* 5. Recurring Bills & Subscriptions */}
      <div className="noir-card p-6 lg:col-span-2 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5] flex items-center gap-1.5">
              <Repeat className="w-4 h-4 text-[#EFD395]" />
              Detected Recurring Bills & Subscriptions
            </h3>
            <p className="text-xs text-[#A4A4A4]">
              Auto-detected ~25–35 day cadence with ≤ 5% variance (suppressed from spend-spike alerts)
            </p>
          </div>
          <div className="px-3.5 py-1.5 rounded-full bg-[#262625] border border-[#EFD395]/30 text-[#EFD395] text-xs font-semibold tabular-nums">
            Fixed Monthly Commitment: {formatMoney(recurring?.monthly_commitment_total ?? 0, currency)}
          </div>
        </div>

        {!recurring || recurring.items.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#777674]">
            No recurring monthly bills detected yet (requires ≥ 2 monthly occurrences).
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {recurring.items.map((item) => (
              <div
                key={item.merchant}
                className="rounded-2xl bg-[#141414]/90 border border-[#262625] hover:border-[#434343] p-4 flex items-center justify-between gap-3 text-xs transition"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#F5F5F5] truncate">{item.merchant}</div>
                  <div className="text-[11px] text-[#777674] mt-0.5">
                    {item.category_name} · Every ~{item.cadence_days}d
                  </div>
                  <div className="text-[11px] text-[#A4A4A4] mt-0.5 tabular-nums">
                    Next: <span className="text-[#EFD395]">{item.next_expected_date}</span>
                  </div>
                </div>
                <div className="text-sm font-bold tabular-nums text-[#F5F5F5] shrink-0">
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
