import React, { useState } from "react";
import { X } from "lucide-react";
import { api } from "../api/client";
import type { Budget, Category } from "../types";

interface BudgetsModalProps {
  open: boolean;
  categories: Category[];
  budgets: Budget[];
  onClose: () => void;
  onSaved: () => void;
}

export const BudgetsModal: React.FC<BudgetsModalProps> = ({
  open,
  categories,
  budgets,
  onClose,
  onSaved,
}) => {
  const initialMap: Record<number, string> = {};
  for (const c of categories) {
    const existing = budgets.find((b) => b.category_id === c.id);
    initialMap[c.id] = existing ? String(existing.monthly_limit) : "";
  }

  const [limits, setLimits] = useState<Record<number, string>>(initialMap);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const editableCats = categories.filter((c) => c.slug !== "income" && c.slug !== "uncategorized");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = editableCats
        .map((c) => ({
          category_id: c.id,
          monthly_limit: Number(limits[c.id] || 0),
        }))
        .filter((item) => item.monthly_limit >= 0);
      await api.putBudgets(payload);
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0C1B18]/40 backdrop-blur-md flex items-center justify-center p-4">
      <div className="warm-card w-full max-w-md p-6 space-y-4 bg-[#FBFCFB]/95 dark:bg-slate-900/95">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white">
            Monthly Category Budgets
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="warm-pill p-1.5 text-[#5C6F68] hover:text-[#0C1B18]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {editableCats.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 text-xs">
                <label className="flex items-center gap-2 font-semibold text-[#0C1B18] dark:text-slate-200">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: c.color_hex }}
                  />
                  {c.name}
                </label>
                <input
                  type="number"
                  min={0}
                  step="100"
                  value={limits[c.id] ?? ""}
                  onChange={(e) =>
                    setLimits((prev) => ({ ...prev, [c.id]: e.target.value }))
                  }
                  placeholder="0"
                  className="w-28 px-3 py-1.5 text-right tabular-nums rounded-full border border-[#C7D3CC]/80 dark:border-white/10 bg-white dark:bg-slate-950/60 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/35"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#C7D3CC]/50 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="warm-pill px-4 py-1.5 text-xs font-semibold text-[#0C1B18]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 text-xs rounded-full bg-[#0C1B18] hover:bg-[#152C27] text-white font-semibold shadow-sm"
            >
              {saving ? "Saving..." : "Save Budgets"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
