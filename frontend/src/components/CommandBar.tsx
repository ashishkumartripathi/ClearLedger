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
    <header className="w-full pt-6 pb-2 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Left: Bold Editorial Page Title */}
        <h1 className="text-3xl font-extrabold tracking-tight text-[#0C1B18] dark:text-white">
          {title}
        </h1>

        {/* Center: Floating White Pill Month Selector + Airy Quick Add Input */}
        <div className="flex-1 min-w-[260px] max-w-2xl flex flex-wrap items-center gap-2.5">
          <div className="warm-pill flex items-center gap-1.5 px-3.5 py-2 text-xs">
            <Calendar className="w-3.5 h-3.5 text-[#0D9488]" />
            <input
              type="month"
              value={month}
              onChange={(e) => onMonthChange(e.target.value)}
              className="bg-transparent text-[#0C1B18] dark:text-slate-100 font-semibold focus:outline-none tabular-nums"
            />
          </div>

          <form onSubmit={handleSubmit} className="flex-1 min-w-[210px]">
            <div className="warm-pill relative flex items-center transition-all focus-within:ring-2 focus-within:ring-[#0D9488]/35">
              <Command className="w-3.5 h-3.5 text-[#5C6F68] absolute left-3.5 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder='Quick add: "380 coffee blue tokai"'
                className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-transparent text-[#0C1B18] dark:text-slate-100 placeholder:text-[#5C6F68] focus:outline-none"
              />
            </div>
          </form>
        </div>

        {/* Right: Solid #0C1B18 Pill CTA + Export Chips + Notification Bell */}
        <div className="flex items-center gap-2.5">
          {text.trim() ? (
            <button
              type="button"
              onClick={() => void submitQuick()}
              disabled={submitting}
              className="px-4 py-2 rounded-full bg-[#0C1B18] hover:bg-[#152C27] text-white text-xs font-semibold flex items-center gap-1.5 shadow-md transition disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5 text-[#10B981]" />
              Quick Add
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenManualTx}
                className="warm-pill px-3.5 py-2 text-xs font-semibold text-[#0C1B18] dark:text-slate-100 hover:bg-white flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5 text-[#0D9488]" />
                <span className="hidden sm:inline">New Transaction</span>
              </button>
              <button
                type="button"
                onClick={onJumpToImport}
                className="px-4 py-2 rounded-full bg-[#0C1B18] hover:bg-[#152C27] text-white text-xs font-semibold flex items-center gap-1.5 shadow-md transition"
              >
                <UploadCloud className="w-3.5 h-3.5 text-[#10B981]" />
                Import CSV
              </button>
            </>
          )}

          {/* Compact Export Pill */}
          <div className="hidden lg:flex items-center warm-pill overflow-hidden text-xs">
            <span className="px-2.5 py-2 text-[#5C6F68] flex items-center border-r border-[#C7D3CC]/60 dark:border-white/10">
              <Download className="w-3.5 h-3.5" />
            </span>
            {(["xlsx", "csv", "pdf"] as const).map((fmt) => (
              <a
                key={fmt}
                href={api.exportUrl(month, fmt)}
                className="px-2.5 py-2 font-semibold uppercase hover:bg-[#DFF3EC]/60 dark:hover:bg-slate-800 text-[#0C1B18] dark:text-slate-200 border-r last:border-r-0 border-[#C7D3CC]/60 dark:border-white/10 transition"
              >
                {fmt}
              </a>
            ))}
          </div>

          {/* Notification Bell with Burnished Amber-Copper Badge */}
          <button
            type="button"
            onClick={onJumpToAlerts}
            title="View Calm Alerts"
            className="warm-pill relative p-2.5 text-[#0C1B18] dark:text-slate-200 hover:bg-white transition"
          >
            <Bell className="w-4 h-4" />
            {unreadAlertsCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-r from-[#D97706] to-[#EA580C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow">
                {unreadAlertsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Animated Live Quick-Entry Preview Pills */}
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
              <span className="text-[#B45309] font-semibold">{error}</span>
            ) : (
              preview && (
                <>
                  <span className="text-[#5C6F68] font-medium">Parsed:</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#DFF3EC] text-[#0F766E] font-semibold tabular-nums">
                    {preview.amount != null
                      ? `${preview.direction === "credit" ? "+" : "-"}${formatMoney(preview.amount, currency)}`
                      : "No amount"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FEF0D8] text-[#B45309] font-semibold">
                    {preview.clean_merchant}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/80 text-[#5C6F68] tabular-nums">
                    {preview.tx_date}
                  </span>
                  {preview.suggested_category_name && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#0C1B18] text-white font-medium">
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
