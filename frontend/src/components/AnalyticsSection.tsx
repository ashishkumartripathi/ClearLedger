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
import { AnimatedNumber } from "./AnimatedNumber";
import { SpotlightCard } from "./SpotlightCard";

interface AnalyticsSectionProps {
  summary: AnalyticsSummary | null;
  trends: TrendsResponse | null;
  heatmap: HeatmapResponse | null;
  recurring: RecurringBillsResponse | null;
  selectedCategoryId: number | null;
  onSelectCategory: (catId: number | null) => void;
  isDark?: boolean;
}

const DARK_BAR_PALETTE = ["#FF5500", "#FFFFFF", "#9A9A9A", "#525252", "#2A2A2A"];
const LIGHT_BAR_PALETTE = ["#FF5500", "#111111", "#525252", "#737373", "#A3A3A3"];

const CarbonTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ name?: string; value?: number }>;
  label?: string;
  currency: string;
}> = ({ active, payload, label, currency }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white/95 dark:bg-[#0E0E0E]/95 backdrop-blur-xl border border-neutral-200 dark:border-[#333333] shadow-2xl rounded-2xl px-3.5 py-2.5 text-xs space-y-1 text-[#0A0A0A] dark:text-[#F5F5F5]">
      {label && <div className="font-semibold text-[#0A0A0A] dark:text-white">{label}</div>}
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 font-mono tabular-nums">
          <span className="text-neutral-500 dark:text-[#9A9A9A]">{entry.name ?? "Amount"}</span>
          <span className="font-semibold text-[#FF5500] dark:text-[#FF8C38]">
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
  isDark = true,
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
        return "bg-[#FF5500] text-white dark:text-[#050505] font-bold shadow-[0_0_16px_rgba(255,85,0,0.45)] dark:shadow-[0_0_16px_rgba(255,85,0,0.6)]";
      case 3:
        return "bg-[#D94800] dark:bg-[#B83D00] text-white";
      case 2:
        return "bg-[#FF5500]/25 dark:bg-[#4A2511] text-[#B83D00] dark:text-[#FF8C38]";
      case 1:
        return "bg-[#FF5500]/10 dark:bg-[#222222] text-neutral-700 dark:text-[#D4D4D4]";
      default:
        return "bg-[#EFEFF2] dark:bg-[#141414] text-neutral-400 dark:text-[#737373]";
    }
  };

  const gridStroke = isDark ? "#222222" : "#E5E7EB";
  const tickMuted = isDark ? "#737373" : "#525252";
  const tickPrimary = isDark ? "#D4D4D4" : "#262626";
  const spendingStroke = isDark ? "#FFFFFF" : "#111111";
  const barPalette = isDark ? DARK_BAR_PALETTE : LIGHT_BAR_PALETTE;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Category Breakdown */}
      <SpotlightCard className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-white">Category Breakdown</h3>
            <p className="text-xs text-neutral-500 dark:text-[#9A9A9A]">Click any bar to filter & jump to Ledger</p>
          </div>
          {selectedCategoryId !== null && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="px-3 py-1 rounded-full bg-[#FF5500] text-white dark:text-black text-xs font-bold"
            >
              Clear filter
            </button>
          )}
        </div>
        <div className="h-64">
          {catData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-neutral-400 dark:text-[#737373]">
              No spending recorded for {summary.month}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={catData} layout="vertical" margin={{ left: 8, right: 20 }}>
                <defs>
                  <filter id="barNeon" x="-10%" y="-20%" width="120%" height="140%">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  type="number"
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 11, fill: tickMuted }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={122}
                  tick={{ fontSize: 11, fill: tickPrimary }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<CarbonTooltip currency={currency} />} cursor={{ fill: "rgba(255,85,0,0.06)" }} />
                <Bar
                  dataKey="spent"
                  name="Spent"
                  radius={[0, 10, 10, 0]}
                  cursor="pointer"
                  filter={isDark ? "url(#barNeon)" : undefined}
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
                      fill={barPalette[idx % barPalette.length]}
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
      </SpotlightCard>

      {/* 2. 6-Month Spending vs. Income Trend */}
      <SpotlightCard className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-white">
              6-Month Spending vs. Income Trend
            </h3>
            <p className="text-xs text-neutral-500 dark:text-[#9A9A9A]">
              Historical monthly totals from your local ledger
            </p>
          </div>
          <div className="carbon-well flex items-center gap-3 px-3 py-1 text-[11px] font-medium text-neutral-700 dark:text-[#D4D4D4]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#FF5500] shadow-[0_0_8px_#FF5500]" />
              Income
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#111111] dark:bg-white" />
              Spending
            </span>
          </div>
        </div>

        <div className="h-64">
          {!trends || trends.months.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-neutral-400 dark:text-[#737373]">
              No trend data yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends.months} margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="solarAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF5500" stopOpacity={isDark ? 0.38 : 0.24} />
                    <stop offset="95%" stopColor="#FF5500" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="whiteAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={spendingStroke} stopOpacity={isDark ? 0.22 : 0.14} />
                    <stop offset="95%" stopColor={spendingStroke} stopOpacity={0.02} />
                  </linearGradient>
                  <filter id="lineNeon" x="-10%" y="-20%" width="120%" height="140%">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: tickMuted }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 11, fill: tickMuted }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<CarbonTooltip currency={currency} />} />
                <Area
                  type="monotone"
                  dataKey="total_income"
                  name="Income"
                  stroke="#FF5500"
                  fill="url(#solarAreaGrad)"
                  strokeWidth={2.4}
                  filter={isDark ? "url(#lineNeon)" : undefined}
                />
                <Area
                  type="monotone"
                  dataKey="total_spent"
                  name="Spent"
                  stroke={spendingStroke}
                  fill="url(#whiteAreaGrad)"
                  strokeWidth={2.0}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </SpotlightCard>

      {/* 3. Weekday-Aligned Daily Spending Heatmap */}
      <SpotlightCard className="p-6">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-white">
              Daily Spending Intensity ({summary.month})
            </h3>
            <p className="text-xs font-mono text-neutral-500 dark:text-[#9A9A9A] tabular-nums">
              Peak day:{" "}
              <span className="text-[#FF5500] dark:text-[#FF8C38] font-semibold">
                {formatMoney(heatmap?.max_daily_spend ?? 0, currency)}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-1 text-[10px] font-mono text-neutral-500 dark:text-[#737373]">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((lvl) => (
              <span key={lvl} className={`w-3 h-3 rounded-md ${intensityClass(lvl)}`} />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 mb-1.5 text-[10px] font-mono font-semibold text-neutral-500 dark:text-[#737373] text-center uppercase">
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
              className={`rounded-xl p-1.5 text-center text-xs font-mono tabular-nums transition-transform duration-200 hover:-translate-y-0.5 ${intensityClass(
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
      </SpotlightCard>

      {/* 4. Category Trim "What-If" Simulator */}
      <SpotlightCard className="p-6 flex flex-col justify-between">
        <div>
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-white flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-[#FF5500]" />
              Category Trim “What-If” Simulator
            </h3>
            <p className="text-xs text-neutral-500 dark:text-[#9A9A9A]">
              Pure arithmetic projection on your top 3 discretionary categories
            </p>
          </div>

          {top3Discretionary.length === 0 ? (
            <div className="py-10 text-center text-xs text-neutral-400 dark:text-[#737373]">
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
                      <span className="font-medium text-[#0A0A0A] dark:text-white">
                        {c.name}{" "}
                        <span className="text-neutral-500 dark:text-[#737373] font-mono tabular-nums">
                          ({formatMoney(c.spent, currency)})
                        </span>
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#FF5500] dark:text-[#FF8C38]">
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
                        background: `linear-gradient(90deg, #FF5500 0%, #FF8C38 ${fillPct}%, ${
                          isDark ? "#242424" : "#E5E7EB"
                        } ${fillPct}%)`,
                      }}
                      className="w-full solar-slider"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 p-4 rounded-2xl bg-[#FF5500]/10 border border-[#FF5500]/30 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#FF5500]" />
            <span className="text-neutral-700 dark:text-[#D4D4D4]">Projected Monthly Trim:</span>{" "}
            <strong className="text-sm font-mono text-[#FF5500] dark:text-[#FF8C38]">
              <AnimatedNumber value={projectedMonthlySavings} currency={currency} />
            </strong>
          </div>
          <div>
            <span className="text-neutral-500 dark:text-[#9A9A9A]">Annualized:</span>{" "}
            <strong className="text-sm font-mono text-[#0A0A0A] dark:text-white">
              <AnimatedNumber value={projectedMonthlySavings * 12} currency={currency} />
            </strong>
          </div>
        </div>
      </SpotlightCard>

      {/* 5. Recurring Bills & Subscriptions */}
      <SpotlightCard className="p-6 lg:col-span-2 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-white flex items-center gap-1.5">
              <Repeat className="w-4 h-4 text-[#FF5500]" />
              Detected Recurring Bills & Subscriptions
            </h3>
            <p className="text-xs text-neutral-500 dark:text-[#9A9A9A]">
              Auto-detected ~25–35 day cadence with ≤ 5% variance (suppressed from spend-spike alerts)
            </p>
          </div>
          <div className="px-3.5 py-1.5 rounded-full bg-[#FF5500]/10 dark:bg-[#FF5500]/15 border border-[#FF5500]/30 text-[#FF5500] dark:text-[#FF8C38] text-xs font-mono font-semibold tabular-nums">
            Fixed Monthly Commitment: {formatMoney(recurring?.monthly_commitment_total ?? 0, currency)}
          </div>
        </div>

        {!recurring || recurring.items.length === 0 ? (
          <div className="py-6 text-center text-xs text-neutral-400 dark:text-[#737373]">
            No recurring monthly bills detected yet (requires ≥ 2 monthly occurrences).
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {recurring.items.map((item) => (
              <div
                key={item.merchant}
                className="rounded-2xl bg-[#F8F8FA] dark:bg-[#0B0B0B]/90 border border-neutral-200 dark:border-[#242424] hover:border-[#FF5500]/40 p-4 flex items-center justify-between gap-3 text-xs transition"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#0A0A0A] dark:text-white truncate">{item.merchant}</div>
                  <div className="text-[11px] text-neutral-500 dark:text-[#737373] mt-0.5">
                    {item.category_name} · Every ~{item.cadence_days}d
                  </div>
                  <div className="text-[11px] font-mono text-neutral-500 dark:text-[#9A9A9A] mt-0.5 tabular-nums">
                    Next: <span className="text-[#FF5500] dark:text-[#FF8C38]">{item.next_expected_date}</span>
                  </div>
                </div>
                <div className="text-sm font-mono font-bold tabular-nums text-[#0A0A0A] dark:text-white shrink-0">
                  {formatMoney(item.avg_amount, currency)}
                </div>
              </div>
            ))}
          </div>
        )}
      </SpotlightCard>
    </section>
  );
};
