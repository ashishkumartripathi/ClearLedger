import React, { useState } from "react";
import { X } from "lucide-react";
import { api } from "../api/client";
import type { Category } from "../types";

interface ManualTxModalProps {
  open: boolean;
  categories: Category[];
  onClose: () => void;
  onCreated: () => void;
}

export const ManualTxModal: React.FC<ManualTxModalProps> = ({
  open,
  categories,
  onClose,
  onCreated,
}) => {
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [direction, setDirection] = useState<"debit" | "credit">("debit");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = Number(amount);
    if (!numAmt || numAmt <= 0 || !description.trim()) {
      setError("Please enter a valid positive amount and description.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.createTransaction({
        tx_date: txDate,
        amount: numAmt,
        direction,
        raw_description: description.trim(),
        category_id: categoryId ? Number(categoryId) : null,
        notes: notes.trim() || null,
      });
      setAmount("");
      setDescription("");
      setNotes("");
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save transaction");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0C1B18]/40 backdrop-blur-md flex items-center justify-center p-4">
      <div className="warm-card w-full max-w-md p-6 space-y-4 bg-[#FBFCFB]/95 dark:bg-slate-900/95">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white">
            New Manual Transaction
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="warm-pill p-1.5 text-[#5C6F68] hover:text-[#0C1B18]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {/* Credit / Debit Toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#E8EFEA] dark:bg-slate-800">
            {(["debit", "credit"] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setDirection(dir)}
                className={`py-1.5 rounded-full font-semibold capitalize transition ${
                  direction === dir
                    ? "bg-[#0C1B18] text-white shadow-sm"
                    : "text-[#5C6F68]"
                }`}
              >
                {dir === "debit" ? "Debit (Expense)" : "Credit (Income)"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-[#5C6F68]">Date</label>
              <input
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-[#C7D3CC]/80 dark:border-white/10 bg-white dark:bg-slate-950/60 tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-[#5C6F68]">Amount</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="450.00"
                required
                className="w-full px-3 py-2 rounded-xl border border-[#C7D3CC]/80 dark:border-white/10 bg-white dark:bg-slate-950/60 tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-[#5C6F68]">Merchant / Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Blue Tokai Coffee"
              required
              className="w-full px-3 py-2 rounded-xl border border-[#C7D3CC]/80 dark:border-white/10 bg-white dark:bg-slate-950/60"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-[#5C6F68]">
              Category (leave Auto for 3-Tier Glass-Box)
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#C7D3CC]/80 dark:border-white/10 bg-white dark:bg-slate-950/60"
            >
              <option value="">Auto-categorize (Rules → Heuristic → ML)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-[#5C6F68]">Notes (optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note"
              className="w-full px-3 py-2 rounded-xl border border-[#C7D3CC]/80 dark:border-white/10 bg-white dark:bg-slate-950/60"
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-[#FEF0D8] text-[#B45309] font-medium">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#C7D3CC]/50 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="warm-pill px-4 py-1.5 font-semibold text-[#0C1B18]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-full bg-[#0C1B18] hover:bg-[#152C27] text-white font-semibold"
            >
              {saving ? "Saving..." : "Save Transaction"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
