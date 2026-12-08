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
    <div className="fixed inset-0 z-50 bg-black/60 dark:bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md p-6 space-y-4 rounded-[24px] bg-white dark:bg-[#0E0E0E] border border-neutral-200 dark:border-[#242424] shadow-2xl text-[#0A0A0A] dark:text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-white">New Manual Transaction</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full border border-neutral-200 dark:border-[#242424] text-neutral-500 dark:text-[#9A9A9A] hover:border-[#FF5500] hover:text-[#FF5500]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#F5F5F7] dark:bg-[#050505] border border-neutral-200 dark:border-[#242424]">
            {(["debit", "credit"] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setDirection(dir)}
                className={`py-1.5 rounded-full font-bold capitalize transition ${
                  direction === dir
                    ? "bg-[#FF5500] text-white dark:text-black"
                    : "text-neutral-500 dark:text-[#737373] hover:text-[#0A0A0A] dark:hover:text-[#D4D4D4]"
                }`}
              >
                {dir === "debit" ? "Debit (Expense)" : "Credit (Income)"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-medium text-neutral-500 dark:text-[#9A9A9A]">Date</label>
              <input
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#050505] text-[#0A0A0A] dark:text-white font-mono tabular-nums dark:[color-scheme:dark]"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-neutral-500 dark:text-[#9A9A9A]">Amount</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="450.00"
                required
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#050505] text-[#0A0A0A] dark:text-white font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-medium text-neutral-500 dark:text-[#9A9A9A]">Merchant / Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Blue Tokai Coffee"
              required
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#050505] text-[#0A0A0A] dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="font-medium text-neutral-500 dark:text-[#9A9A9A]">
              Category (leave Auto for 3-Tier Glass-Box)
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#050505] text-neutral-700 dark:text-[#D4D4D4] dark:[color-scheme:dark]"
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
            <label className="font-medium text-neutral-500 dark:text-[#9A9A9A]">Notes (optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note"
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#050505] text-[#0A0A0A] dark:text-white"
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-[#1A110C] border border-[#FF5500]/40 text-[#FF5500] dark:text-[#FF8C38] font-medium">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-[#242424]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-full border border-neutral-200 dark:border-[#242424] text-neutral-700 dark:text-[#D4D4D4] font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-1.5 rounded-full bg-[#FF5500] hover:bg-[#FF6B1A] text-white dark:text-black font-bold"
            >
              {saving ? "Saving..." : "Save Transaction"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
