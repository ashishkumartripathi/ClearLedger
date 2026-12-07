import React from "react";
import { Info, Search, Trash2 } from "lucide-react";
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
  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Glass-Box Transaction Ledger ({transactions.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Every row shows its exact categorization source, confidence, and human-readable reason
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search merchant or narration..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <select
            value={selectedCategoryId ?? ""}
            onChange={(e) =>
              onSelectCategory(e.target.value ? Number(e.target.value) : null)
            }
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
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
            className={`px-2.5 py-1.5 text-xs rounded-lg border font-medium ${
              onlyNeedsReview
                ? "border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            }`}
          >
            Needs Review Only
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-2.5 font-medium">Date</th>
              <th className="px-4 py-2.5 font-medium">Merchant & Narration</th>
              <th className="px-4 py-2.5 font-medium">Category</th>
              <th className="px-4 py-2.5 font-medium">Glass-Box Why</th>
              <th className="px-4 py-2.5 font-medium text-right">Amount</th>
              <th className="px-3 py-2.5 font-medium text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                  No transactions match the current filter.
                </td>
              </tr>
            ) : (
              transactions.map((tx) => (
                <tr
                  key={tx.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                >
                  <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-slate-500 dark:text-slate-400">
                    {tx.tx_date}
                  </td>
                  <td className="px-4 py-2.5 max-w-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {tx.clean_merchant}
                      </span>
                      {tx.payment_rail && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-semibold">
                          {tx.payment_rail}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">
                      {tx.raw_description}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <select
                      value={tx.category_id}
                      onChange={(e) => onChangeCategory(tx.id, Number(e.target.value))}
                      className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-2.5 max-w-sm">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          tx.category_source === "user_rule" || tx.category_source === "user_manual"
                            ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                            : tx.category_source === "uncategorized"
                            ? "bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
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
                    className={`px-4 py-2.5 whitespace-nowrap text-right font-semibold tabular-nums ${
                      tx.direction === "credit"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {tx.direction === "credit" ? "+" : "-"}
                    {formatMoney(tx.amount, currency)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteTx(tx.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded"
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
