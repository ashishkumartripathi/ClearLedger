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
import { Sliders, Sparkles } from "lucide-react";
import { formatMoney } from "../api/client";
import type { AnalyticsSummary, HeatmapResponse, TrendsResponse } from "../types";

interface AnalyticsSectionProps {
  summary: AnalyticsSummary | null;
  trends: TrendsResponse | null;
  heatmap: HeatmapResponse | null;
  selectedCategoryId: number | null;
  onSelectCategory: (catId: number | null) => void;
}

const FrostedTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
  currency: string;
  dark?: boolean;
}> = ({ active, payload, label, currency, dark }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div
      className={`backdrop-blur-xl shadow-xl rounded-xl px-3 py-2 text-xs space-y-1 border ${
        dark
          ? "bg-[#0B1120]/90 border-white/15 text-white"
          : "bg-white/90 border-slate-200/80 text-slate-900"
      }`}
    >
      {label && <div className="font-semibold">{label}</div>}
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 tabular-nums">
          <span className={dark ? "text-slate-300" : "text-slate-500"}>
            {entry.name ?? "Amount"}
          </span>
          <span className="font-semibold">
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
  selectedCategoryId,
  onSelectCategory,
}) => {
  const [trimPcts, setTrimPcts] = useState<Record<number, number>>({});

  const top3Discretionary = useMemo(() => {
    if (!summary) return [];
    const strict = summary.categories.filter(
      (c) =>
        c.spent > 0 &&
        c.slug !== "housing" &&
        c.slug !== "income" &&
        c.slug !== "utilities"
    );
    const list =
      strict.length > 0
        ? strict
        : summary.categories.filter(
            (c) => c.spent > 0 && c.slug !== "housing" && c.slug !== "income"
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
        return "bg-gradient-to-br from-indigo-600 to-slate-900 text-white shadow-sm shadow-indigo-500/25";
      case 3:
        return "bg-gradient-to-br from-emerald-400 to-teal-500 text-white";
      case 2:
        return "bg-emerald-200/85 dark:bg-emerald-800/70 text-emerald-950 dark:text-emerald-100";
      case 1:
        return "bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300";
      default:
        return "bg-white/60 dark:bg-slate-800/50 text-slate-400 border border-slate-200/60 dark:border-white/5";
    }
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* 1. Top-Left: Category Breakdown (Bright Porcelain) */}
      <div className="glass-card p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Category Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any bar to filter & jump to Ledger
            </p>
          </div>
          {selectedCategoryId !== null && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-xs font-medium"
            >
              Clear filter
            </button>
          )}
        </div>
        <div className="h-64">
          {catData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              No spending recorded for {summary.month}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={catData} layout="vertical" margin={{ left: 8, right: 20 }}>
                <defs>
                  {catData.map((c) => (
                    <linearGradient
                      key={`grad-${c.category_id}`}
                      id={`bar-grad-${c.category_id}`}
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="0"
                    >
                      <stop offset="0%" stopColor={c.color_hex} stopOpacity={0.78} />
                      <stop offset="100%" stopColor={c.color_hex} stopOpacity={1} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={122}
                  tick={{ fontSize: 11, fill: "#334155" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<FrostedTooltip currency={currency} />} cursor={{ fill: "rgba(99,102,241,0.06)" }} />
                <Bar
                  dataKey="spent"
                  name="Spent"
                  radius={[0, 8, 8, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    const cid = entry?.category_id;
                    if (typeof cid === "number") {
                      onSelectCategory(selectedCategoryId === cid ? null : cid);
                    }
                  }}
                >
                  {catData.map((entry) => (
                    <Cell
                      key={entry.category_id}
                      fill={`url(#bar-grad-${entry.category_id})`}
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

      {/* 2. Top-Right: 6-Month Spending vs. Income Trend (Smoked Obsidian) */}
      <div className="obsidian-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              6-Month Spending vs. Income Trend
            </h3>
            <p className="text-xs text-slate-400">
              Historical monthly totals from your local ledger
            </p>
          </div>
          <div className="flex items-center gap-3 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] text-slate-200">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#34D399]" />
              Income
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#818CF8]" />
              Spending
            </span>
          </div>
        </div>

        <div className="h-64">
          {!trends || trends.months.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              No trend data yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends.months} margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="obsIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#34D399" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#34D399" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="obsSpentGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#818CF8" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#818CF8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: "#cbd5e1" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 11, fill: "#cbd5e1" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<FrostedTooltip currency={currency} dark />} />
                <Area
                  type="monotone"
                  dataKey="total_income"
                  name="Income"
                  stroke="#34D399"
                  fill="url(#obsIncomeGrad)"
                  strokeWidth={2.5}
                />
                <Area
                  type="monotone"
                  dataKey="total_spent"
                  name="Spent"
                  stroke="#818CF8"
                  fill="url(#obsSpentGrad)"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* 3. Bottom-Left: Weekday-Aligned Daily Spending Heatmap (Bright Porcelain) */}
      <div className="glass-card p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Daily Spending Intensity ({summary.month})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Peak day: {formatMoney(heatmap?.max_daily_spend ?? 0, currency)}
            </p>
          </div>
          <div className="flex items-center gap-1 text-[10px] text-slate-400">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((lvl) => (
              <span key={lvl} className={`w-3 h-3 rounded-md ${intensityClass(lvl)}`} />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 mb-1.5 text-[10px] font-semibold text-slate-400 text-center uppercase">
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
              <div className="font-semibold">{d.day}</div>
              <div className="text-[10px] opacity-85 truncate">
                {d.amount > 0 ? Math.round(d.amount) : "—"}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Bottom-Right: Category Trim "What-If" Simulator (Smoked Obsidian) */}
      <div className="obsidian-card p-5 flex flex-col justify-between">
        <div>
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-emerald-400" />
              Category Trim “What-If” Simulator
            </h3>
            <p className="text-xs text-slate-400">
              Pure arithmetic projection on your top 3 discretionary categories
            </p>
          </div>

          {top3Discretionary.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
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
                      <span className="font-medium text-slate-100">
                        {c.name}{" "}
                        <span className="text-slate-400 tabular-nums">
                          ({formatMoney(c.spent, currency)})
                        </span>
                      </span>
                      <span className="tabular-nums font-semibold text-emerald-300">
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
                        background: `linear-gradient(90deg, #34d399 0%, #22d3ee ${fillPct}%, rgba(255,255,255,0.14) ${fillPct}%)`,
                      }}
                      className="w-full glass-slider"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-300" />
            <span className="text-slate-300">Projected Monthly Trim:</span>{" "}
            <strong className="text-sm tabular-nums text-emerald-300">
              {formatMoney(projectedMonthlySavings, currency)}
            </strong>
          </div>
          <div>
            <span className="text-slate-400">Annualized:</span>{" "}
            <strong className="text-sm tabular-nums text-white">
              {formatMoney(projectedMonthlySavings * 12, currency)}
            </strong>
          </div>
        </div>
      </div>
    </section>
  );
};
