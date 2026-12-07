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
import { Sliders } from "lucide-react";
import { formatMoney } from "../api/client";
import type { AnalyticsSummary, HeatmapResponse, TrendsResponse } from "../types";

interface AnalyticsSectionProps {
  summary: AnalyticsSummary | null;
  trends: TrendsResponse | null;
  heatmap: HeatmapResponse | null;
  selectedCategoryId: number | null;
  onSelectCategory: (catId: number | null) => void;
}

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
    const discretionary = summary.categories
      .filter((c) => c.spent > 0 && c.slug !== "housing" && c.slug !== "income")
      .slice(0, 3);
    return discretionary;
  }, [summary]);

  const projectedMonthlySavings = useMemo(() => {
    return top3Discretionary.reduce((acc, c) => {
      const pct = trimPcts[c.category_id] ?? 15;
      return acc + (c.spent * pct) / 100;
    }, 0);
  }, [top3Discretionary, trimPcts]);

  if (!summary) return null;

  const currency = summary.currency;
  const catData = summary.categories.filter((c) => c.spent > 0);

  const intensityClass = (lvl: number) => {
    switch (lvl) {
      case 4:
        return "bg-emerald-600 dark:bg-emerald-500 text-white";
      case 3:
        return "bg-emerald-400 dark:bg-emerald-600 text-slate-900 dark:text-white";
      case 2:
        return "bg-emerald-200 dark:bg-emerald-800 text-slate-900 dark:text-slate-100";
      case 1:
        return "bg-emerald-100 dark:bg-emerald-950 text-slate-700 dark:text-slate-300";
      default:
        return "bg-slate-100 dark:bg-slate-800/70 text-slate-400";
    }
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 1. Category Breakdown (Click to Filter Ledger) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Category Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any bar to filter the ledger below
            </p>
          </div>
          {selectedCategoryId !== null && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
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
              <BarChart data={catData} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(val: number) => formatMoney(val, currency)}
                  contentStyle={{
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="spent"
                  radius={[0, 4, 4, 0]}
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
                      fill={entry.color_hex}
                      opacity={
                        selectedCategoryId === null || selectedCategoryId === entry.category_id
                          ? 1
                          : 0.3
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* 2. 6-Month Spending Trend */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            6-Month Spending vs. Income Trend
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Historical monthly totals from your local ledger
          </p>
        </div>
        <div className="h-64">
          {!trends || trends.months.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              No trend data yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends.months} margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => formatMoney(val, currency)} />
                <Area
                  type="monotone"
                  dataKey="total_income"
                  name="Income"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.12}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="total_spent"
                  name="Spent"
                  stroke="#0f172a"
                  fill="#64748b"
                  fillOpacity={0.2}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* 3. Spending Intensity Calendar Heatmap */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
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
              <span key={lvl} className={`w-3 h-3 rounded-sm ${intensityClass(lvl)}`} />
            ))}
            <span>More</span>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {heatmap?.days.map((d) => (
            <div
              key={d.date}
              title={`${d.date}: ${formatMoney(d.amount, currency)} (${d.tx_count} tx)`}
              className={`rounded-md p-1.5 text-center text-xs tabular-nums transition ${intensityClass(
                d.intensity
              )}`}
            >
              <div className="font-medium">{d.day}</div>
              <div className="text-[10px] opacity-80 truncate">
                {d.amount > 0 ? Math.round(d.amount) : "—"}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Category Trim "What-If" Simulator */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-slate-500" />
                Category Trim “What-If” Simulator
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pure arithmetic projection on your top 3 discretionary categories
              </p>
            </div>
          </div>

          {top3Discretionary.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Log transactions to simulate category trims
            </div>
          ) : (
            <div className="space-y-3">
              {top3Discretionary.map((c) => {
                const pct = trimPcts[c.category_id] ?? 15;
                const saved = (c.spent * pct) / 100;
                return (
                  <div key={c.category_id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {c.name}{" "}
                        <span className="text-slate-400 tabular-nums">
                          ({formatMoney(c.spent, currency)})
                        </span>
                      </span>
                      <span className="tabular-nums font-medium text-emerald-600 dark:text-emerald-400">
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
                      className="w-full accent-slate-900 dark:accent-emerald-400"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
          <div>
            <span className="text-slate-500 dark:text-slate-400">Projected Monthly Trim:</span>{" "}
            <strong className="text-sm tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatMoney(projectedMonthlySavings, currency)}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Annualized:</span>{" "}
            <strong className="text-sm tabular-nums text-slate-900 dark:text-slate-100">
              {formatMoney(projectedMonthlySavings * 12, currency)}
            </strong>
          </div>
        </div>
      </div>
    </section>
  );
};
