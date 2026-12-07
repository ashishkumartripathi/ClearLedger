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
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md p-6 space-y-4 rounded-[24px] bg-[#141414] border border-[#2B2B2B] shadow-2xl text-[#F5F5F5]">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#F5F5F5]">
            Monthly Category Budgets
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full border border-[#2B2B2B] text-[#A4A4A4] hover:border-[#EFD395] hover:text-[#EFD395]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {editableCats.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 text-xs">
                <label className="font-medium text-[#D1D1D1]">{c.name}</label>
                <input
                  type="number"
                  min={0}
                  step="100"
                  value={limits[c.id] ?? ""}
                  onChange={(e) =>
                    setLimits((prev) => ({ ...prev, [c.id]: e.target.value }))
                  }
                  placeholder="0"
                  className="w-28 px-3 py-1.5 text-right tabular-nums rounded-full border border-[#2B2B2B] bg-[#0B0B0B] text-[#F5F5F5] focus:outline-none focus:border-[#EFD395]"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#262625]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-full border border-[#2B2B2B] text-xs font-medium text-[#D1D1D1]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 text-xs rounded-full bg-[#EFD395] hover:bg-[#F5DFA8] text-[#131313] font-semibold"
            >
              {saving ? "Saving..." : "Save Budgets"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
