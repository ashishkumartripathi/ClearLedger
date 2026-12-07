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
        className="inline-flex flex-wrap items-center gap-1 p-1.5 rounded-full bg-white/55 dark:bg-slate-900/60 backdrop-blur-2xl border border-white/80 dark:border-white/10 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.1),inset_0_1px_0_rgba(255,255,255,0.85)]"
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
                isActive
                  ? "text-slate-900 dark:text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="active-glass-tab"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-white/95 dark:bg-slate-800/95 shadow-[0_4px_16px_-2px_rgba(99,102,241,0.22),inset_0_1px_0_#fff] dark:shadow-[0_4px_16px_-2px_rgba(0,0,0,0.45)] border border-white/90 dark:border-white/10"
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <Icon
                  className={`w-4 h-4 ${
                    isActive
                      ? "text-indigo-600 dark:text-indigo-400"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                />
                <span>{tab.label}</span>
                {tab.badge != null && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full tabular-nums ${
                      tab.badgeTone === "amber"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/30"
                        : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-400/30"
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
