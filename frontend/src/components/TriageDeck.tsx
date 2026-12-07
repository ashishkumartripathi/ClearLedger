import React, { useEffect, useState } from "react";
import { CheckCircle2, Keyboard, Sparkles } from "lucide-react";
import { api, formatMoney } from "../api/client";
import type { Category, Transaction } from "../types";

interface TriageDeckProps {
  transactions: Transaction[];
  categories: Category[];
  currency: string;
  onTriaged: () => void;
}

export const TriageDeck: React.FC<TriageDeckProps> = ({
  transactions,
  categories,
  currency,
  onTriaged,
}) => {
  const queue = transactions.filter((t) => t.needs_review);
  const [rememberMerchant, setRememberMerchant] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);

  const assignableCats = categories.filter((c) => c.slug !== "uncategorized").slice(0, 9);
  const activeTx = queue[0] ?? null;

  const assignCategory = async (txId: number, categoryId: number) => {
    setSavingId(txId);
    try {
      await api.patchTransactionCategory(txId, categoryId, rememberMerchant);
      onTriaged();
    } finally {
      setSavingId(null);
    }
  };

  useEffect(() => {
    if (!activeTx) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const num = Number(e.key);
      if (num >= 1 && num <= 9) {
        const cat = assignableCats[num - 1];
        if (cat) {
          e.preventDefault();
          void assignCategory(activeTx.id, cat.id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTx?.id, rememberMerchant, assignableCats.length]);

  if (queue.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          <span className="font-medium text-slate-800 dark:text-slate-200">
            10-Second Triage Deck is clear
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Every transaction has a high-confidence or rule-backed category.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border-2 border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            10-Second Needs Review Triage ({queue.length} remaining)
          </h3>
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500">
            <Keyboard className="w-3 h-3" /> Press 1–9 to assign
          </span>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={rememberMerchant}
            onChange={(e) => setRememberMerchant(e.target.checked)}
            className="rounded border-slate-300"
          />
          Remember for this merchant (creates Tier-1 rule)
        </label>
      </div>

      {activeTx && (
        <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {activeTx.clean_merchant}
                </span>
                <span className="text-xs text-slate-400 tabular-nums">{activeTx.tx_date}</span>
                {activeTx.payment_rail && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {activeTx.payment_rail}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                {activeTx.raw_description}
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                {activeTx.explanation}
              </p>
            </div>
            <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {activeTx.direction === "credit" ? "+" : "-"}
              {formatMoney(activeTx.amount, currency)}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {assignableCats.map((cat, idx) => (
              <button
                key={cat.id}
                type="button"
                disabled={savingId === activeTx.id}
                onClick={() => assignCategory(activeTx.id, cat.id)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-900 hover:text-white dark:hover:bg-slate-100 dark:hover:text-slate-900 text-xs font-medium flex items-center gap-1.5 transition"
              >
                <span className="text-[10px] opacity-60 tabular-nums">{idx + 1}</span>
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: cat.color_hex }}
                />
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
