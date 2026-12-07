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
        {/* Left: Editorial Serif Title */}
        <h1 className="font-serif text-4xl font-medium tracking-tight text-[#F5F5F5]">
          {title}
        </h1>

        {/* Center: Sleek Hairline Pill Bar (Month Picker + Quick Add) */}
        <div className="flex-1 min-w-[260px] max-w-2xl flex flex-wrap items-center gap-2.5">
          <div className="bg-[#141414]/90 border border-[#2B2B2B] rounded-full flex items-center gap-2 px-3.5 py-2 text-xs">
            <Calendar className="w-3.5 h-3.5 text-[#EFD395]" />
            <input
              type="month"
              value={month}
              onChange={(e) => onMonthChange(e.target.value)}
              className="bg-transparent text-[#F5F5F5] font-medium focus:outline-none tabular-nums [color-scheme:dark]"
            />
          </div>

          <form onSubmit={handleSubmit} className="flex-1 min-w-[210px]">
            <div className="bg-[#141414]/90 border border-[#2B2B2B] rounded-full relative flex items-center transition-all focus-within:border-[#EFD395] focus-within:shadow-[0_0_0_2px_rgba(239,211,149,0.14)]">
              <Command className="w-3.5 h-3.5 text-[#777674] absolute left-3.5 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder='Quick add: "380 coffee blue tokai" (Ctrl+K)'
                className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-transparent text-[#D1D1D1] placeholder:text-[#777674] focus:outline-none"
              />
            </div>
          </form>
        </div>

        {/* Right: Hairline + Champagne Gold CTAs, Export Well, Notification Bell */}
        <div className="flex items-center gap-2.5">
          {text.trim() ? (
            <button
              type="button"
              onClick={() => void submitQuick()}
              disabled={submitting}
              className="bg-[#EFD395] hover:bg-[#F5DFA8] text-[#131313] font-semibold rounded-full px-5 py-2 text-xs flex items-center gap-1.5 shadow-[0_8px_24px_-6px_rgba(239,211,149,0.35)] transition disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Quick Add
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenManualTx}
                className="px-3.5 py-2 rounded-full bg-[#141414]/90 border border-[#2B2B2B] hover:border-[#4B4A48] text-xs font-medium text-[#D1D1D1] flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5 text-[#EFD395]" />
                <span className="hidden sm:inline">New Transaction</span>
              </button>
              <button
                type="button"
                onClick={onJumpToImport}
                className="bg-[#EFD395] hover:bg-[#F5DFA8] text-[#131313] font-semibold rounded-full px-5 py-2 text-xs flex items-center gap-1.5 shadow-[0_8px_24px_-6px_rgba(239,211,149,0.35)] transition"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Import CSV
              </button>
            </>
          )}

          {/* Export Well */}
          <div className="hidden lg:flex items-center noir-well overflow-hidden text-xs">
            <span className="px-2.5 py-2 text-[#777674] flex items-center border-r border-[#262625]">
              <Download className="w-3.5 h-3.5" />
            </span>
            {(["xlsx", "csv", "pdf"] as const).map((fmt) => (
              <a
                key={fmt}
                href={api.exportUrl(month, fmt)}
                className="px-2.5 py-2 font-medium uppercase hover:bg-[#1E1E1D] hover:text-[#EFD395] text-[#A4A4A4] border-r last:border-r-0 border-[#262625] transition"
              >
                {fmt}
              </a>
            ))}
          </div>

          {/* Circular Hairline Notification Bell */}
          <button
            type="button"
            onClick={onJumpToAlerts}
            title="View Calm Alerts"
            className="relative p-2.5 rounded-full bg-[#141414]/90 border border-[#2B2B2B] hover:border-[#EFD395]/60 text-[#D1D1D1] transition"
          >
            <Bell className="w-4 h-4" />
            {unreadAlertsCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EFD395] text-[#131313] text-[10px] font-bold flex items-center justify-center tabular-nums">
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
              <span className="text-[#EFD395] font-medium">{error}</span>
            ) : (
              preview && (
                <>
                  <span className="text-[#777674] font-medium">Parsed:</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#262625] border border-[#434343] text-[#EFD395] font-semibold tabular-nums">
                    {preview.amount != null
                      ? `${preview.direction === "credit" ? "+" : "-"}${formatMoney(preview.amount, currency)}`
                      : "No amount"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#262625] border border-[#434343] text-[#F5F5F5] font-medium">
                    {preview.clean_merchant}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#141414] border border-[#2B2B2B] text-[#A4A4A4] tabular-nums">
                    {preview.tx_date}
                  </span>
                  {preview.suggested_category_name && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#EFD395]/15 border border-[#EFD395]/30 text-[#EFD395] font-medium">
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
