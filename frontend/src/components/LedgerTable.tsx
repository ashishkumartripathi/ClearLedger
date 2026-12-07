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
    <section className="noir-card overflow-hidden p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#F5F5F5]">
            Glass-Box Transaction Ledger ({transactions.length})
          </h3>
          <p className="text-xs text-[#A4A4A4]">
            Every row shows its exact categorization source, confidence, and human-readable reason
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCat && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="px-3 py-1.5 rounded-full bg-[#EFD395] text-[#131313] text-xs font-semibold flex items-center gap-1.5"
            >
              {activeCat.name}
              <X className="w-3 h-3" />
            </button>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#777674] absolute left-3 top-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search merchant or narration..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-full border border-[#2B2B2B] bg-[#141414] text-[#D1D1D1] placeholder:text-[#777674] focus:outline-none focus:border-[#EFD395]"
            />
          </div>

          <select
            value={selectedCategoryId ?? ""}
            onChange={(e) =>
              onSelectCategory(e.target.value ? Number(e.target.value) : null)
            }
            className="px-3 py-1.5 text-xs rounded-full border border-[#2B2B2B] bg-[#141414] text-[#D1D1D1] focus:outline-none focus:border-[#EFD395] [color-scheme:dark]"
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
                ? "border-[#EFD395] bg-[#EFD395] text-[#131313] font-semibold"
                : "border-[#2B2B2B] bg-[#141414] text-[#D1D1D1] hover:border-[#4B4A48]"
            }`}
          >
            Needs Review Only
          </button>
        </div>
      </div>

      {/* #1D1D1C Header Strip + Hairline #262625 Rows */}
      <div className="overflow-x-auto rounded-2xl border border-[#262625]">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#1D1D1C] text-[#828383] uppercase tracking-wider">
            <tr>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Merchant & Narration</th>
              <th className="px-4 py-3 font-semibold">Category</th>
              <th className="px-4 py-3 font-semibold">Glass-Box Why</th>
              <th className="px-4 py-3 font-semibold text-right">Amount</th>
              <th className="px-3 py-3 font-semibold text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#262625] bg-[#141414]/60">
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-[#777674]">
                  No transactions match the current filter.
                </td>
              </tr>
            ) : (
              transactions.map((tx) => (
                <tr
                  key={tx.id}
                  className="hover:bg-[#222220] transition-colors"
                >
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#828383]">
                    {tx.tx_date}
                  </td>
                  <td className="px-4 py-3 max-w-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-[#F5F5F5] truncate">
                        {tx.clean_merchant}
                      </span>
                      {tx.payment_rail && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#262625] border border-[#434343] text-[#EFD395] font-medium">
                          {tx.payment_rail}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#777674] font-mono truncate">
                      {tx.raw_description}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <select
                      value={tx.category_id}
                      onChange={(e) => onChangeCategory(tx.id, Number(e.target.value))}
                      className="px-2.5 py-1 rounded-full border border-[#2B2B2B] bg-[#141414] text-xs font-medium text-[#D1D1D1] focus:outline-none focus:border-[#EFD395] [color-scheme:dark]"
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
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          tx.category_source === "user_rule" || tx.category_source === "user_manual"
                            ? "bg-[#EFD395]/15 text-[#EFD395]"
                            : tx.category_source === "heuristic_rule"
                            ? "bg-[#D1D1D1]/10 text-[#D1D1D1]"
                            : tx.category_source === "ml_model"
                            ? "bg-[#A4A4A4]/15 text-[#F5F5F5]"
                            : "bg-[#4B4A48]/40 text-[#EFD395]"
                        }`}
                      >
                        {SOURCE_LABELS[tx.category_source] ?? tx.category_source} ·{" "}
                        {Math.round(tx.confidence * 100)}%
                      </span>
                    </div>
                    <div
                      className="text-[11px] text-[#828383] mt-0.5 flex items-center gap-1 truncate"
                      title={tx.explanation}
                    >
                      <Info className="w-3 h-3 shrink-0 text-[#777674]" />
                      <span className="truncate">{tx.explanation}</span>
                    </div>
                  </td>
                  <td
                    className={`px-4 py-3 whitespace-nowrap text-right font-semibold tabular-nums ${
                      tx.direction === "credit" ? "text-[#EFD395]" : "text-[#F5F5F5]"
                    }`}
                  >
                    {tx.direction === "credit" ? "+" : "-"}
                    {formatMoney(tx.amount, currency)}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteTx(tx.id)}
                      className="p-1.5 text-[#777674] hover:text-[#EFD395] rounded-full hover:bg-[#262625] transition"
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
