import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Calendar, Command, Download, Plus, UploadCloud } from "lucide-react";
import { api, formatMoney } from "../api/client";
import type { QuickEntryParsed } from "../types";
import type { ActiveTab } from "./SidebarRail";

interface CommandBarProps {
  title: string;
  month: string;
  onMonthChange: (m: string) => void;
  currency: string;
  unreadAlertsCount: number;
  onQuickLogged: () => void;
  onJumpToImport: () => void;
  onJumpToAlerts: () => void;
  onOpenManualTx: () => void;
  activeTab: ActiveTab;
}

export const CommandBar: React.FC<CommandBarProps> = ({
  title,
  month,
  onMonthChange,
  currency,
  unreadAlertsCount,
  onQuickLogged,
  onJumpToImport,
  onJumpToAlerts,
  onOpenManualTx,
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

  const submitQuick = async () => {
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitQuick();
  };

  return (
    <header className="w-full pt-6 pb-2 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Left: Tight-Tracked Geometric Plus Jakarta Sans Title */}
        <h1 className="font-sans text-3xl sm:text-4xl font-bold tracking-tight text-[#0A0A0A] dark:text-white">
          {title}
        </h1>

        {/* Center: Studio / Carbon Pill Bar (Month Picker + Quick Add) */}
        <div className="flex-1 min-w-[260px] max-w-2xl flex flex-wrap items-center gap-2.5">
          <div className="bg-white dark:bg-[#0E0E0E]/95 border border-neutral-200 dark:border-[#242424] rounded-full flex items-center gap-2 px-3.5 py-2 text-xs shadow-sm dark:shadow-none">
            <Calendar className="w-3.5 h-3.5 text-[#FF5500]" />
            <input
              type="month"
              value={month}
              onChange={(e) => onMonthChange(e.target.value)}
              className="bg-transparent text-[#0A0A0A] dark:text-white font-mono font-medium focus:outline-none tabular-nums dark:[color-scheme:dark]"
            />
          </div>

          <form onSubmit={handleSubmit} className="flex-1 min-w-[210px]">
            <div className="bg-white dark:bg-[#0E0E0E]/95 border border-neutral-200 dark:border-[#242424] rounded-full relative flex items-center transition-all shadow-sm dark:shadow-none focus-within:border-[#FF5500] focus-within:shadow-[0_0_0_2px_rgba(255,85,0,0.22)]">
              <Command className="w-3.5 h-3.5 text-neutral-400 dark:text-[#737373] absolute left-3.5 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder='Quick add: "380 coffee blue tokai" (Ctrl+K)'
                className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-transparent text-[#0A0A0A] dark:text-[#F5F5F5] placeholder:text-neutral-400 dark:placeholder:text-[#737373] focus:outline-none"
              />
            </div>
          </form>
        </div>

        {/* Right: Hairline + Solar Orange Bloom CTAs, Export Well, Bell */}
        <div className="flex items-center gap-2.5">
          {text.trim() ? (
            <button
              type="button"
              onClick={() => void submitQuick()}
              disabled={submitting}
              className="bg-[#FF5500] hover:bg-[#FF6B1A] text-white dark:text-black font-bold rounded-full px-5 py-2 text-xs flex items-center gap-1.5 shadow-[0_8px_22px_-4px_rgba(255,85,0,0.45)] dark:shadow-[0_0_28px_-4px_rgba(255,85,0,0.55)] transition disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Quick Add
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenManualTx}
                className="px-3.5 py-2 rounded-full bg-white dark:bg-[#0E0E0E] border border-neutral-200 dark:border-[#242424] hover:border-[#FF5500]/50 text-xs font-medium text-neutral-700 dark:text-[#D4D4D4] flex items-center gap-1.5 shadow-sm dark:shadow-none transition"
              >
                <Plus className="w-3.5 h-3.5 text-[#FF5500]" />
                <span className="hidden sm:inline">New Transaction</span>
              </button>
              <button
                type="button"
                onClick={onJumpToImport}
                className="bg-[#FF5500] hover:bg-[#FF6B1A] text-white dark:text-black font-bold rounded-full px-5 py-2 text-xs flex items-center gap-1.5 shadow-[0_8px_22px_-4px_rgba(255,85,0,0.45)] dark:shadow-[0_0_28px_-4px_rgba(255,85,0,0.55)] transition"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Import CSV
              </button>
            </>
          )}

          {/* Export Well */}
          <div className="hidden lg:flex items-center carbon-well overflow-hidden text-xs">
            <span className="px-2.5 py-2 text-neutral-500 dark:text-[#737373] flex items-center border-r border-neutral-200 dark:border-[#242424]">
              <Download className="w-3.5 h-3.5" />
            </span>
            {(["xlsx", "csv", "pdf"] as const).map((fmt) => (
              <a
                key={fmt}
                href={api.exportUrl(month, fmt)}
                className="px-2.5 py-2 font-mono font-medium uppercase hover:bg-neutral-200/70 dark:hover:bg-[#1A1A1A] hover:text-[#FF5500] text-neutral-600 dark:text-[#9A9A9A] border-r last:border-r-0 border-neutral-200 dark:border-[#242424] transition"
              >
                {fmt}
              </a>
            ))}
          </div>

          {/* Notification Bell */}
          <button
            type="button"
            onClick={onJumpToAlerts}
            title="View Calm Alerts"
            className="relative p-2.5 rounded-full bg-white dark:bg-[#0E0E0E] border border-neutral-200 dark:border-[#242424] hover:border-[#FF5500]/60 text-neutral-700 dark:text-[#D4D4D4] shadow-sm dark:shadow-none transition"
          >
            <Bell className="w-4 h-4" />
            {unreadAlertsCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF5500] text-white dark:text-black text-[10px] font-bold flex items-center justify-center font-mono tabular-nums">
                {unreadAlertsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Live Quick-Entry Parsed Chips */}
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
              <span className="text-[#FF8C38] font-medium">{error}</span>
            ) : (
              preview && (
                <>
                  <span className="text-[#737373] font-mono">PARSED:</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FF5500]/15 border border-[#FF5500]/30 text-[#FF8C38] font-mono font-semibold tabular-nums">
                    {preview.amount != null
                      ? `${preview.direction === "credit" ? "+" : "-"}${formatMoney(preview.amount, currency)}`
                      : "No amount"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-[#181818] border border-neutral-200 dark:border-[#2A2A2A] text-[#0A0A0A] dark:text-white font-medium">
                    {preview.clean_merchant}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-[#0E0E0E] border border-neutral-200 dark:border-[#242424] text-neutral-600 dark:text-[#9A9A9A] font-mono tabular-nums">
                    {preview.tx_date}
                  </span>
                  {preview.suggested_category_name && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FF5500] text-white dark:text-black font-semibold">
                      {preview.suggested_category_name} ({Math.round(preview.confidence * 100)}%)
                    </span>
                  )}
                </>
              )
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
