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
      <div className="glass-card p-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5 text-sm">
          <span className="p-1.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
          </span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">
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
    <div className="glass-card relative p-5 bg-gradient-to-br from-amber-50/75 via-white/80 to-orange-50/55 dark:from-amber-950/30 dark:via-slate-900/70 dark:to-slate-900/60 border-amber-200/75 dark:border-amber-700/40 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-400/25">
            <Sparkles className="w-4 h-4" />
          </span>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            10-Second Needs Review Triage ({queue.length} remaining)
          </h3>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-medium shadow-sm">
            <Keyboard className="w-3 h-3 text-emerald-300" /> Press 1–9
          </span>
        </div>

        <label className="glass-pill px-3 py-1 flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={rememberMerchant}
            onChange={(e) => setRememberMerchant(e.target.checked)}
            className="rounded border-slate-300 accent-slate-900"
          />
          Remember for this merchant (Tier-1 rule)
        </label>
      </div>

      {/* Layered 3D-feel Card Stack */}
      <div className="relative pb-2">
        {queue.length > 1 && (
          <div className="absolute inset-x-3 bottom-0 h-6 rounded-2xl bg-white/60 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/10 backdrop-blur-md pointer-events-none" />
        )}

        <AnimatePresence mode="wait">
          {activeTx && (
            <motion.div
              key={activeTx.id}
              initial={{ opacity: 0, y: 8, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, transition: { duration: 0.18 } }}
              transition={{ duration: 0.2 }}
              className="relative z-10 rounded-2xl bg-white/90 dark:bg-slate-900/85 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-[0_12px_30px_-10px_rgba(15,23,42,0.12)] p-4 space-y-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-base text-slate-900 dark:text-slate-100">
                      {activeTx.clean_merchant}
                    </span>
                    <span className="text-xs text-slate-400 tabular-nums">{activeTx.tx_date}</span>
                    {activeTx.payment_rail && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-400/20">
                        {activeTx.payment_rail}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                    {activeTx.raw_description}
                  </p>
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-1.5 font-medium">
                    {activeTx.explanation}
                  </p>
                </div>
                <div className="text-xl font-bold tabular-nums text-slate-950 dark:text-slate-100">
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
                    className="group px-3 py-1.5 rounded-full bg-white/90 dark:bg-slate-800/80 border border-slate-200/90 dark:border-white/10 hover:bg-slate-900 hover:text-white hover:border-slate-900 hover:shadow-md text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2 transition-all hover:-translate-y-0.5"
                  >
                    <span className="text-[10px] text-slate-400 group-hover:text-slate-300 font-semibold tabular-nums">
                      {idx + 1}
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-full transition-transform group-hover:scale-125"
                      style={{
                        backgroundColor: cat.color_hex,
                        boxShadow: `0 0 8px ${cat.color_hex}66`,
                      }}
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
