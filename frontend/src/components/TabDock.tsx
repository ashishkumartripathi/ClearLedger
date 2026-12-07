import React from "react";
import { motion } from "framer-motion";
import { BarChart3, FolderKanban, LayoutDashboard, ListOrdered } from "lucide-react";

export type ActiveTab = "overview" | "analytics" | "ledger" | "import_rules";

interface TabDockProps {
  activeTab: ActiveTab;
  onChange: (tab: ActiveTab) => void;
  needsReviewCount: number;
  unreadAlertsCount: number;
}

export const TabDock: React.FC<TabDockProps> = ({
  activeTab,
  onChange,
  needsReviewCount,
  unreadAlertsCount,
}) => {
  const tabs: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeTone?: "amber" | "rose";
  }[] = [
    {
      id: "overview",
      label: "Overview",
      icon: LayoutDashboard,
      badge: needsReviewCount > 0 ? needsReviewCount : undefined,
      badgeTone: "amber",
    },
    {
      id: "analytics",
      label: "Analytics",
      icon: BarChart3,
    },
    {
      id: "ledger",
      label: "Ledger",
      icon: ListOrdered,
    },
    {
      id: "import_rules",
      label: "Import & Rules",
      icon: FolderKanban,
      badge: unreadAlertsCount > 0 ? unreadAlertsCount : undefined,
      badgeTone: "rose",
    },
  ];

  return (
    <div className="flex justify-center px-4">
      <nav
        aria-label="Primary sections"
        className="obsidian-pill inline-flex flex-wrap items-center gap-1 p-1.5 rounded-full"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`relative px-4 py-2 rounded-full text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors ${
                isActive ? "text-slate-950 font-semibold" : "text-slate-300 hover:text-white"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="active-glass-tab"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-white shadow-[0_6px_20px_-2px_rgba(255,255,255,0.35)]"
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <Icon
                  className={`w-4 h-4 ${
                    isActive ? "text-indigo-600" : "text-slate-400"
                  }`}
                />
                <span>{tab.label}</span>
                {tab.badge != null && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full tabular-nums ${
                      isActive
                        ? tab.badgeTone === "amber"
                          ? "bg-amber-500 text-white"
                          : "bg-rose-500 text-white"
                        : tab.badgeTone === "amber"
                        ? "bg-amber-400/20 text-amber-300"
                        : "bg-rose-400/20 text-rose-300"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
