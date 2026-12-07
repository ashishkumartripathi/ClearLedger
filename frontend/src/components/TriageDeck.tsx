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
      <div className="rounded-2xl bg-white/90 dark:bg-slate-900/70 px-5 py-4 shadow-sm flex items-center gap-3 text-sm">
        <span className="p-1.5 rounded-full bg-[#10B981]/15 text-[#10B981]">
          <CheckCircle2 className="w-4 h-4" />
        </span>
        <span className="font-semibold text-[#111322] dark:text-slate-100">
          10-Second Triage Deck is clear
        </span>
        <span className="text-xs text-[#8E8D8A]">
          Every transaction has a high-confidence or rule-backed category.
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-xl bg-[#FCE6E2] text-[#E85A4F]">
            <Sparkles className="w-4 h-4" />
          </span>
          <span className="text-xs font-semibold text-[#111322] dark:text-slate-200">
            {queue.length} transaction{queue.length > 1 ? "s" : ""} waiting
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full bg-[#111322] text-white font-medium">
            <Keyboard className="w-3 h-3 text-[#F06D5B]" /> Press 1–9
          </span>
        </div>

        <label className="warm-pill px-3 py-1 flex items-center gap-2 text-xs font-medium text-[#111322] dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={rememberMerchant}
            onChange={(e) => setRememberMerchant(e.target.checked)}
            className="rounded accent-[#E85A4F]"
          />
          Remember for this merchant
        </label>
      </div>

      {/* Layered Floating White Card Stack */}
      <div className="relative pb-2">
        {queue.length > 1 && (
          <div className="absolute inset-x-4 bottom-0 h-5 rounded-2xl bg-white/60 dark:bg-slate-800/50 border border-white/80 dark:border-white/10 pointer-events-none" />
        )}

        <AnimatePresence mode="wait">
          {activeTx && (
            <motion.div
              key={activeTx.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 40, transition: { duration: 0.18 } }}
              transition={{ duration: 0.18 }}
              className="relative z-10 rounded-2xl bg-white/95 dark:bg-slate-900/90 px-5 py-4 shadow-[0_10px_28px_-10px_rgba(17,19,34,0.1)] border border-white space-y-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base text-[#111322] dark:text-slate-100">
                      {activeTx.clean_merchant}
                    </span>
                    <span className="text-xs text-[#8E8D8A] tabular-nums">{activeTx.tx_date}</span>
                    {activeTx.payment_rail && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FCE6E2] text-[#E85A4F]">
                        {activeTx.payment_rail}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#8E8D8A] mt-0.5 font-mono">
                    {activeTx.raw_description}
                  </p>
                  <p className="text-xs text-[#E85A4F] mt-1 font-medium">
                    {activeTx.explanation}
                  </p>
                </div>
                <div className="text-xl font-extrabold tabular-nums text-[#111322] dark:text-slate-100">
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
                    className="group px-3 py-1.5 rounded-full bg-[#FCFBF8] dark:bg-slate-800 border border-[#EAE7DC] dark:border-white/10 hover:bg-[#FCE6E2] hover:border-[#E85A4F]/40 hover:text-[#E85A4F] text-xs font-semibold text-[#111322] dark:text-slate-200 flex items-center gap-2 transition-all hover:-translate-y-0.5"
                  >
                    <span className="text-[10px] text-[#8E8D8A] group-hover:text-[#E85A4F] tabular-nums">
                      {idx + 1}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: cat.color_hex }}
                    />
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
