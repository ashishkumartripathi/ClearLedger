import React, { useEffect, useRef, useState } from "react";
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
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center font-bold text-sm tracking-tight">
              CL
            </div>
            <div>
              <span className="font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                ClearLedger
              </span>
              <span className="hidden sm:inline-block ml-2 text-xs text-slate-500 dark:text-slate-400">
                Privacy-First Glass-Box Analyzer
              </span>
            </div>
          </div>

          {/* Quick Entry Command Input */}
          <form onSubmit={handleSubmit} className="flex-1 min-w-[260px] max-w-xl">
            <div className="relative flex items-center">
              <Command className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder='Quick add: "380 coffee blue tokai" or "450 uber yesterday" (Ctrl+K)'
                className="w-full pl-9 pr-20 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
              />
              <button
                type="submit"
                disabled={submitting || !text.trim()}
                className="absolute right-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </form>

          {/* Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="month"
                value={month}
                onChange={(e) => onMonthChange(e.target.value)}
                className="bg-transparent text-slate-800 dark:text-slate-200 font-medium focus:outline-none tabular-nums"
              />
            </div>

            {/* Export Bar */}
            <div className="hidden md:flex items-center rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
              <span className="px-2 py-1.5 bg-slate-50 dark:bg-slate-900 text-slate-500 flex items-center gap-1 border-r border-slate-200 dark:border-slate-700">
                <Download className="w-3.5 h-3.5" />
                Export
              </span>
              {(["xlsx", "csv", "pdf"] as const).map((fmt) => (
                <a
                  key={fmt}
                  href={api.exportUrl(month, fmt)}
                  className="px-2.5 py-1.5 font-medium uppercase hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-r last:border-r-0 border-slate-200 dark:border-slate-700"
                >
                  {fmt}
                </a>
              ))}
            </div>

            <button
              type="button"
              onClick={onSeedDemo}
              disabled={busyDemo}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
              title="Load 90-day realistic sample data"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden sm:inline">Demo Data</span>
            </button>

            <button
              type="button"
              onClick={onResetDemo}
              disabled={busyDemo}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-rose-600"
              title="Reset all local data"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleDark}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Toggle light/dark mode"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Live Quick-Entry Preview Pills */}
        {(preview || error) && (
          <div className="flex flex-wrap items-center gap-2 text-xs pl-1">
            {error ? (
              <span className="text-rose-600 dark:text-rose-400 font-medium">{error}</span>
            ) : (
              preview && (
                <>
                  <span className="text-slate-400">Parsed preview:</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-medium tabular-nums">
                    {preview.amount != null
                      ? `${preview.direction === "credit" ? "+" : "-"}${formatMoney(preview.amount, currency)}`
                      : "No amount"}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-medium">
                    Merchant: {preview.clean_merchant}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 tabular-nums">
                    Date: {preview.tx_date}
                  </span>
                  {preview.suggested_category_name && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      {preview.suggested_category_name} ({Math.round(preview.confidence * 100)}%)
                    </span>
                  )}
                </>
              )
            )}
          </div>
        )}
      </div>
    </header>
  );
};
