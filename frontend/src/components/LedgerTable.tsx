import React from "react";
import { Info, Search, Trash2, X } from "lucide-react";
import { formatMoney } from "../api/client";
import type { Category, Transaction } from "../types";

interface LedgerTableProps {
  transactions: Transaction[];
  categories: Category[];
  currency: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategoryId: number | null;
  onSelectCategory: (catId: number | null) => void;
  onlyNeedsReview: boolean;
  onToggleNeedsReview: () => void;
  onChangeCategory: (txId: number, catId: number) => void;
  onDeleteTx: (txId: number) => void;
}

const SOURCE_LABELS: Record<string, string> = {
  user_manual: "Manual",
  user_rule: "User Rule",
  heuristic_rule: "Heuristic",
  ml_model: "ML Model",
  uncategorized: "Needs Review",
};

export const LedgerTable: React.FC<LedgerTableProps> = ({
  transactions,
  categories,
  currency,
  searchQuery,
  onSearchChange,
  selectedCategoryId,
  onSelectCategory,
  onlyNeedsReview,
  onToggleNeedsReview,
  onChangeCategory,
  onDeleteTx,
}) => {
  const activeCat = categories.find((c) => c.id === selectedCategoryId) ?? null;

  return (
    <section className="glass-card overflow-hidden p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Glass-Box Transaction Ledger ({transactions.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Every row shows its exact categorization source, confidence, and human-readable reason
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCat && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-medium flex items-center gap-1.5 shadow-sm"
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: activeCat.color_hex }}
              />
              {activeCat.name}
              <X className="w-3 h-3" />
            </button>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search merchant or narration..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-full border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-950/60 focus:outline-none focus:ring-2 focus:ring-indigo-400/40"
            />
          </div>

          <select
            value={selectedCategoryId ?? ""}
            onChange={(e) =>
              onSelectCategory(e.target.value ? Number(e.target.value) : null)
            }
            className="px-3 py-1.5 text-xs rounded-full border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-950/60 focus:outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleNeedsReview}
            className={`px-3 py-1.5 text-xs rounded-full border font-medium transition ${
              onlyNeedsReview
                ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                : "border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-slate-950/50 text-slate-600 dark:text-slate-300 hover:bg-white"
            }`}
          >
            Needs Review Only
          </button>
        </div>
      </div>

      {/* Midnight Obsidian Table Header Bar + Porcelain Rows */}
      <div className="overflow-x-auto rounded-xl border border-slate-200/70 dark:border-white/10">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900 text-slate-200 uppercase tracking-wider">
            <tr>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Merchant & Narration</th>
              <th className="px-4 py-3 font-semibold">Category</th>
              <th className="px-4 py-3 font-semibold">Glass-Box Why</th>
              <th className="px-4 py-3 font-semibold text-right">Amount</th>
              <th className="px-3 py-3 font-semibold text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/50 dark:divide-white/5 bg-white/50 dark:bg-slate-900/40">
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                  No transactions match the current filter.
                </td>
              </tr>
            ) : (
              transactions.map((tx) => (
                <tr
                  key={tx.id}
                  className="hover:bg-white/85 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-500 dark:text-slate-400">
                    {tx.tx_date}
                  </td>
                  <td className="px-4 py-3 max-w-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {tx.clean_merchant}
                      </span>
                      {tx.payment_rail && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-400/20">
                          {tx.payment_rail}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">
                      {tx.raw_description}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <select
                      value={tx.category_id}
                      onChange={(e) => onChangeCategory(tx.id, Number(e.target.value))}
                      className="px-2.5 py-1 rounded-full border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-slate-950/60 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-400/40"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 max-w-sm">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          tx.category_source === "user_rule" || tx.category_source === "user_manual"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/25"
                            : tx.category_source === "uncategorized"
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/25"
                            : tx.category_source === "ml_model"
                            ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-400/25"
                            : "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-400/25"
                        }`}
                      >
                        {SOURCE_LABELS[tx.category_source] ?? tx.category_source} ·{" "}
                        {Math.round(tx.confidence * 100)}%
                      </span>
                    </div>
                    <div
                      className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1 truncate"
                      title={tx.explanation}
                    >
                      <Info className="w-3 h-3 shrink-0 text-slate-400" />
                      <span className="truncate">{tx.explanation}</span>
                    </div>
                  </td>
                  <td
                    className={`px-4 py-3 whitespace-nowrap text-right font-bold tabular-nums ${
                      tx.direction === "credit"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {tx.direction === "credit" ? "+" : "-"}
                    {formatMoney(tx.amount, currency)}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteTx(tx.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-full hover:bg-rose-500/10 transition"
                      title="Delete transaction"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
