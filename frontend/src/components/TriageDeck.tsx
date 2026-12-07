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
      <div className="rounded-2xl bg-[#141414]/90 border border-[#262625] px-5 py-4 flex items-center gap-3 text-sm">
        <span className="p-1.5 rounded-full bg-[#262625] text-[#EFD395]">
          <CheckCircle2 className="w-4 h-4" />
        </span>
        <span className="font-semibold text-[#F5F5F5]">
          10-Second Triage Deck is clear
        </span>
        <span className="text-xs text-[#A4A4A4]">
          Every transaction has a high-confidence or rule-backed category.
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-xl bg-[#262625] border border-[#434343] text-[#EFD395]">
            <Sparkles className="w-4 h-4" />
          </span>
          <span className="text-xs font-semibold text-[#F5F5F5]">
            {queue.length} transaction{queue.length > 1 ? "s" : ""} waiting
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full bg-[#262625] text-[#EFD395] border border-[#434343] font-medium">
            <Keyboard className="w-3 h-3" /> Press 1–9
          </span>
        </div>

        <label className="noir-well px-3 py-1 flex items-center gap-2 text-xs font-medium text-[#D1D1D1] cursor-pointer">
          <input
            type="checkbox"
            checked={rememberMerchant}
            onChange={(e) => setRememberMerchant(e.target.checked)}
            className="rounded accent-[#EFD395]"
          />
          Remember for this merchant
        </label>
      </div>

      <div className="relative pb-2">
        {queue.length > 1 && (
          <div className="absolute inset-x-4 bottom-0 h-5 rounded-2xl bg-[#141414]/70 border border-[#2B2B2B] pointer-events-none" />
        )}

        <AnimatePresence mode="wait">
          {activeTx && (
            <motion.div
              key={activeTx.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 40, transition: { duration: 0.18 } }}
              transition={{ duration: 0.18 }}
              className="relative z-10 rounded-2xl bg-[#1A1A19] px-5 py-4 border border-[#2B2B2B] shadow-xl space-y-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-base text-[#F5F5F5]">
                      {activeTx.clean_merchant}
                    </span>
                    <span className="text-xs text-[#777674] tabular-nums">{activeTx.tx_date}</span>
                    {activeTx.payment_rail && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#262625] text-[#EFD395] border border-[#434343]">
                        {activeTx.payment_rail}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#828383] mt-0.5 font-mono">
                    {activeTx.raw_description}
                  </p>
                  <p className="text-xs text-[#EFD395] mt-1 font-medium">
                    {activeTx.explanation}
                  </p>
                </div>
                <div className="text-xl font-bold tabular-nums text-[#F5F5F5]">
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
                    className="group px-3 py-1.5 rounded-full bg-[#141414] border border-[#2B2B2B] text-[#D1D1D1] hover:bg-[#EFD395] hover:text-[#131313] hover:border-[#EFD395] text-xs font-medium flex items-center gap-2 transition-all"
                  >
                    <span className="text-[10px] text-[#777674] group-hover:text-[#131313] tabular-nums">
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
