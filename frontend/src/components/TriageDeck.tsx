import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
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
      <div className="rounded-2xl bg-[#F8F8FA] dark:bg-[#0B0B0B]/90 border border-neutral-200 dark:border-[#242424] px-5 py-4 flex items-center gap-3 text-sm">
        <span className="p-1.5 rounded-full bg-[#FF5500]/10 dark:bg-[#FF5500]/15 text-[#FF5500] dark:text-[#FF8C38]">
          <CheckCircle2 className="w-4 h-4" />
        </span>
        <span className="font-semibold text-[#0A0A0A] dark:text-white">10-Second Triage Deck is clear</span>
        <span className="text-xs text-neutral-500 dark:text-[#9A9A9A]">
          Every transaction has a high-confidence or rule-backed category.
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-xl bg-[#FF5500]/15 border border-[#FF5500]/30 text-[#FF5500]">
            <Sparkles className="w-4 h-4" />
          </span>
          <span className="text-xs font-semibold text-[#0A0A0A] dark:text-white">
            {queue.length} transaction{queue.length > 1 ? "s" : ""} waiting
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[#FF5500]/10 dark:bg-[#FF5500]/15 text-[#FF5500] dark:text-[#FF8C38] border border-[#FF5500]/30 font-medium">
            <Keyboard className="w-3 h-3" /> Press 1–9
          </span>
        </div>

        <label className="carbon-well px-3 py-1 flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-[#D4D4D4] cursor-pointer">
          <input
            type="checkbox"
            checked={rememberMerchant}
            onChange={(e) => setRememberMerchant(e.target.checked)}
            className="rounded accent-[#FF5500]"
          />
          Remember for this merchant
        </label>
      </div>

      <div className="relative pb-2">
        {queue.length > 1 && (
          <div className="absolute inset-x-4 bottom-0 h-5 rounded-2xl bg-neutral-100 dark:bg-[#0E0E0E] border border-neutral-200 dark:border-[#242424] pointer-events-none" />
        )}

        <AnimatePresence mode="wait">
          {activeTx && (
            <motion.div
              key={activeTx.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 40, transition: { duration: 0.18 } }}
              transition={{ duration: 0.18 }}
              className="relative z-10 rounded-2xl bg-white dark:bg-[#121212] px-5 py-4 border border-neutral-200 dark:border-[#2A2A2A] shadow-lg dark:shadow-xl space-y-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-base text-[#0A0A0A] dark:text-white">
                      {activeTx.clean_merchant}
                    </span>
                    <span className="text-xs font-mono text-neutral-500 dark:text-[#737373] tabular-nums">
                      {activeTx.tx_date}
                    </span>
                    {activeTx.payment_rail && (
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[#FF5500]/10 dark:bg-[#FF5500]/15 text-[#FF5500] dark:text-[#FF8C38] border border-[#FF5500]/30">
                        {activeTx.payment_rail}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-[#737373] mt-0.5 font-mono">
                    {activeTx.raw_description}
                  </p>
                  <p className="text-xs text-[#FF5500] dark:text-[#FF8C38] mt-1 font-medium">
                    {activeTx.explanation}
                  </p>
                </div>
                <div className="text-xl font-mono font-bold tabular-nums text-[#0A0A0A] dark:text-white">
                  {activeTx.direction === "credit" ? "+" : "-"}
                  {formatMoney(activeTx.amount, currency)}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {assignableCats.map((cat, idx) => (
                  <button
                    key={cat.id}
                    type="button"
                    disabled={savingId === activeTx.id}
                    onClick={() => assignCategory(activeTx.id, cat.id)}
                    className="group px-3 py-1.5 rounded-full bg-[#F5F5F7] dark:bg-[#0A0A0A] border border-neutral-200 dark:border-[#242424] text-neutral-700 dark:text-[#D4D4D4] hover:bg-[#FF5500] hover:text-white dark:hover:text-[#050505] hover:font-bold hover:border-[#FF5500] hover:shadow-[0_0_16px_rgba(255,85,0,0.45)] text-xs font-medium flex items-center gap-2 transition-all"
                  >
                    <span className="text-[10px] font-mono text-neutral-400 dark:text-[#737373] group-hover:text-white dark:group-hover:text-[#050505] tabular-nums">
                      {idx + 1}
                    </span>
                    <span>{cat.name}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
