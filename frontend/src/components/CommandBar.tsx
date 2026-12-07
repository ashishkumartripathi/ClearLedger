import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calendar,
  Command,
  Download,
  Moon,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
} from "lucide-react";
import { api, formatMoney } from "../api/client";
import type { QuickEntryParsed } from "../types";

interface CommandBarProps {
  month: string;
  onMonthChange: (m: string) => void;
  currency: string;
  dark: boolean;
  onToggleDark: () => void;
  onQuickLogged: () => void;
  onSeedDemo: () => void;
  onResetDemo: () => void;
  busyDemo: boolean;
}

export const CommandBar: React.FC<CommandBarProps> = ({
  month,
  onMonthChange,
  currency,
  dark,
  onToggleDark,
  onQuickLogged,
  onSeedDemo,
  onResetDemo,
  busyDemo,
}) => {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<QuickEntryParsed | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const trimmed = text.trim();
    if (!trimmed) {
      setPreview(null);
      setError(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const parsed = await api.parseQuickEntry(trimmed);
        setPreview(parsed);
      } catch {
        setPreview(null);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [text]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.createQuickTransaction(trimmed);
      setText("");
      setPreview(null);
      onQuickLogged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log transaction");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sticky top-3 z-40 px-4 sm:px-6">
      <header className="mx-auto max-w-7xl rounded-2xl bg-white/70 dark:bg-slate-900/70 backdrop-blur-2xl border border-white/80 dark:border-white/10 shadow-[0_12px_40px_-12px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] px-4 py-2.5 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-teal-500 text-white flex items-center justify-center font-bold text-xs tracking-tight shadow-md shadow-indigo-500/20">
              CL
            </div>
            <div>
              <span className="font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                ClearLedger
              </span>
              <span className="hidden lg:inline-block ml-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Porcelain Cockpit
              </span>
            </div>
          </div>

          {/* Quick Entry Command Pill */}
          <form onSubmit={handleSubmit} className="flex-1 min-w-[240px] max-w-xl">
            <div className="relative flex items-center rounded-full bg-white/75 dark:bg-slate-950/60 border border-white/90 dark:border-white/10 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] transition-all focus-within:ring-2 focus-within:ring-indigo-400/40 focus-within:bg-white dark:focus-within:bg-slate-900">
              <Command className="w-3.5 h-3.5 text-indigo-500 absolute left-3.5 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder='Quick add: "380 coffee blue tokai" or "450 uber yesterday" (Ctrl+K)'
                className="w-full pl-9 pr-20 py-1.5 text-xs sm:text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting || !text.trim()}
                className="absolute right-1 px-3 py-1 text-xs font-semibold rounded-full bg-gradient-to-r from-indigo-600 to-teal-500 text-white shadow-sm disabled:opacity-35 flex items-center gap-1 transition hover:brightness-105"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </form>

          {/* Controls */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="glass-pill flex items-center gap-1.5 px-3 py-1.5 text-xs">
              <Calendar className="w-3.5 h-3.5 text-indigo-500" />
              <input
                type="month"
                value={month}
                onChange={(e) => onMonthChange(e.target.value)}
                className="bg-transparent text-slate-800 dark:text-slate-200 font-medium focus:outline-none tabular-nums"
              />
            </div>

            {/* Export Pill */}
            <div className="hidden md:flex items-center glass-pill overflow-hidden text-xs">
              <span className="px-2.5 py-1.5 text-slate-500 flex items-center gap-1 border-r border-white/60 dark:border-white/10">
                <Download className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              </span>
              {(["xlsx", "csv", "pdf"] as const).map((fmt) => (
                <a
                  key={fmt}
                  href={api.exportUrl(month, fmt)}
                  className="px-2.5 py-1.5 font-medium uppercase hover:bg-white/80 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-r last:border-r-0 border-white/60 dark:border-white/10 transition"
                >
                  {fmt}
                </a>
              ))}
            </div>

            <button
              type="button"
              onClick={onSeedDemo}
              disabled={busyDemo}
              className="glass-pill px-3 py-1.5 hover:bg-white/90 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 disabled:opacity-50 transition"
              title="Load 90-day realistic sample data"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              <span className="hidden sm:inline">Demo</span>
            </button>

            <button
              type="button"
              onClick={onResetDemo}
              disabled={busyDemo}
              className="glass-pill p-1.5 hover:bg-white/90 dark:hover:bg-slate-800 text-slate-500 hover:text-rose-500 transition"
              title="Reset all local data"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleDark}
              className="glass-pill p-1.5 hover:bg-white/90 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
              title="Toggle light/dark mode"
            >
              {dark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-500" />}
            </button>
          </div>
        </div>

        {/* Animated Live Quick-Entry Preview Chips */}
        <AnimatePresence>
          {(preview || error) && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="flex flex-wrap items-center gap-2 text-xs pl-1"
            >
              {error ? (
                <span className="text-rose-600 dark:text-rose-400 font-medium">{error}</span>
              ) : (
                preview && (
                  <>
                    <span className="text-slate-400 font-medium">Parsed:</span>
                    <motion.span
                      initial={{ scale: 0.92, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/30 font-semibold tabular-nums"
                    >
                      {preview.amount != null
                        ? `${preview.direction === "credit" ? "+" : "-"}${formatMoney(preview.amount, currency)}`
                        : "No amount"}
                    </motion.span>
                    <motion.span
                      initial={{ scale: 0.92, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-400/30 font-medium"
                    >
                      {preview.clean_merchant}
                    </motion.span>
                    <motion.span
                      initial={{ scale: 0.92, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="px-2.5 py-0.5 rounded-full bg-slate-500/10 text-slate-600 dark:text-slate-300 border border-slate-300/40 tabular-nums"
                    >
                      {preview.tx_date}
                    </motion.span>
                    {preview.suggested_category_name && (
                      <motion.span
                        initial={{ scale: 0.92, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-400/30 font-medium"
                      >
                        {preview.suggested_category_name} ({Math.round(preview.confidence * 100)}%)
                      </motion.span>
                    )}
                  </>
                )
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </header>
    </div>
  );
};
