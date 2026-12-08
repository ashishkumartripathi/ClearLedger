import React from "react";
import { Info, Search, Trash2, X } from "lucide-react";
import { formatMoney } from "../api/client";
import type { Category, Transaction } from "../types";
import { SpotlightCard } from "./SpotlightCard";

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
    <SpotlightCard className="overflow-hidden p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-white">
            Glass-Box Transaction Ledger ({transactions.length})
          </h3>
          <p className="text-xs text-neutral-500 dark:text-[#9A9A9A]">
            Every row shows its exact categorization source, confidence, and human-readable reason
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCat && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="px-3 py-1.5 rounded-full bg-[#FF5500] text-white dark:text-black text-xs font-bold flex items-center gap-1.5"
            >
              {activeCat.name}
              <X className="w-3 h-3" />
            </button>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 dark:text-[#737373] absolute left-3 top-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search merchant or narration..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-full border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#0B0B0B] text-[#0A0A0A] dark:text-white placeholder:text-neutral-400 dark:placeholder:text-[#737373] focus:outline-none focus:border-[#FF5500]"
            />
          </div>

          <select
            value={selectedCategoryId ?? ""}
            onChange={(e) =>
              onSelectCategory(e.target.value ? Number(e.target.value) : null)
            }
            className="px-3 py-1.5 text-xs rounded-full border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#0B0B0B] text-neutral-700 dark:text-[#D4D4D4] focus:outline-none focus:border-[#FF5500] dark:[color-scheme:dark]"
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
                ? "border-[#FF5500] bg-[#FF5500] text-white dark:text-black font-bold"
                : "border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#0B0B0B] text-neutral-700 dark:text-[#D4D4D4] hover:border-[#FF5500]/50"
            }`}
          >
            Needs Review Only
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-neutral-200 dark:border-[#242424]">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F5F5F7] dark:bg-[#141414] text-neutral-500 dark:text-[#737373] font-mono uppercase tracking-wider">
            <tr>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Merchant & Narration</th>
              <th className="px-4 py-3 font-semibold">Category</th>
              <th className="px-4 py-3 font-semibold">Glass-Box Why</th>
              <th className="px-4 py-3 font-semibold text-right">Amount</th>
              <th className="px-3 py-3 font-semibold text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-[#242424] bg-white dark:bg-[#0B0B0B]/70">
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-neutral-400 dark:text-[#737373]">
                  No transactions match the current filter.
                </td>
              </tr>
            ) : (
              transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-[#F8F8FA] dark:hover:bg-[#161616] transition-colors">
                  <td className="px-4 py-3 whitespace-nowrap font-mono tabular-nums text-neutral-500 dark:text-[#737373]">
                    {tx.tx_date}
                  </td>
                  <td className="px-4 py-3 max-w-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-[#0A0A0A] dark:text-white truncate">{tx.clean_merchant}</span>
                      {tx.payment_rail && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#FF5500]/10 dark:bg-[#FF5500]/15 border border-[#FF5500]/30 text-[#FF5500] dark:text-[#FF8C38] font-medium">
                          {tx.payment_rail}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-[#737373] font-mono truncate">
                      {tx.raw_description}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <select
                      value={tx.category_id}
                      onChange={(e) => onChangeCategory(tx.id, Number(e.target.value))}
                      className="px-2.5 py-1 rounded-full border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#0E0E0E] text-xs font-medium text-neutral-700 dark:text-[#D4D4D4] focus:outline-none focus:border-[#FF5500] dark:[color-scheme:dark]"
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
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                          tx.category_source === "user_rule" || tx.category_source === "user_manual"
                            ? "bg-[#FF5500]/10 dark:bg-[#FF5500]/15 text-[#FF5500] dark:text-[#FF8C38] border border-[#FF5500]/30"
                            : tx.category_source === "heuristic_rule"
                            ? "bg-neutral-200/70 dark:bg-white/10 text-neutral-700 dark:text-[#D4D4D4]"
                            : tx.category_source === "ml_model"
                            ? "bg-neutral-200 dark:bg-[#9A9A9A]/15 text-[#0A0A0A] dark:text-white"
                            : "bg-[#FF5500] text-white dark:text-black font-bold"
                        }`}
                      >
                        {SOURCE_LABELS[tx.category_source] ?? tx.category_source} ·{" "}
                        {Math.round(tx.confidence * 100)}%
                      </span>
                    </div>
                    <div
                      className="text-[11px] text-neutral-500 dark:text-[#9A9A9A] mt-0.5 flex items-center gap-1 truncate"
                      title={tx.explanation}
                    >
                      <Info className="w-3 h-3 shrink-0 text-neutral-400 dark:text-[#737373]" />
                      <span className="truncate">{tx.explanation}</span>
                    </div>
                  </td>
                  <td
                    className={`px-4 py-3 whitespace-nowrap text-right font-mono font-semibold tabular-nums ${
                      tx.direction === "credit" ? "text-[#FF5500] dark:text-[#FF8C38]" : "text-[#0A0A0A] dark:text-white"
                    }`}
                  >
                    {tx.direction === "credit" ? "+" : "-"}
                    {formatMoney(tx.amount, currency)}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteTx(tx.id)}
                      className="p-1.5 text-neutral-400 dark:text-[#737373] hover:text-[#FF5500] rounded-full hover:bg-neutral-100 dark:hover:bg-[#1E1E1E] transition"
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
    </SpotlightCard>
  );
};
