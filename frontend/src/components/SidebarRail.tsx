import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  FolderKanban,
  LayoutDashboard,
  ListOrdered,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
} from "lucide-react";

export type ActiveTab = "overview" | "analytics" | "ledger" | "import_rules";

interface SidebarRailProps {
  activeTab: ActiveTab;
  onChange: (tab: ActiveTab) => void;
  needsReviewCount: number;
  unreadAlertsCount: number;
  onSeedDemo: () => void;
  onResetDemo: () => void;
  busyDemo: boolean;
  onNavigateHome?: () => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
}

export const SidebarRail: React.FC<SidebarRailProps> = ({
  activeTab,
  onChange,
  needsReviewCount,
  unreadAlertsCount,
  onSeedDemo,
  onResetDemo,
  busyDemo,
  onNavigateHome,
  isDark = true,
  onToggleTheme,
}) => {
  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: "overview",
      label: "Overview",
      icon: LayoutDashboard,
      badge: needsReviewCount > 0 ? needsReviewCount : undefined,
    },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    { id: "ledger", label: "Ledger", icon: ListOrdered },
    {
      id: "import_rules",
      label: "Import & Rules",
      icon: FolderKanban,
      badge: unreadAlertsCount > 0 ? unreadAlertsCount : undefined,
    },
  ];

  return (
    <>
      {/* Desktop Studio / Carbon Left Rail */}
      <aside className="hidden md:flex md:flex-col md:items-center md:justify-between w-20 shrink-0 bg-white dark:bg-[#070707] border-r border-neutral-200 dark:border-[#1F1F1F] text-[#0A0A0A] dark:text-[#F5F5F5] py-6 px-2 sticky top-0 h-screen z-40 transition-colors">
        {/* Top Glowing Solar Orange CL Monogram */}
        <button
          type="button"
          onClick={() => (onNavigateHome ? onNavigateHome() : onChange("overview"))}
          className="h-11 w-11 rounded-xl bg-[#FF5500] hover:bg-[#FF6B1A] text-white dark:text-black font-extrabold text-sm flex items-center justify-center tracking-tight shadow-[0_8px_22px_-4px_rgba(255,85,0,0.5)] dark:shadow-[0_0_24px_-2px_rgba(255,85,0,0.65)] transition"
          title="Back to ClearLedger Home"
        >
          CL
        </button>

        {/* Center Navigation Icons */}
        <nav className="flex flex-col items-center gap-3 w-full" aria-label="Sidebar navigation">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                title={item.label}
                className={`relative w-14 h-12 rounded-2xl flex items-center justify-center transition-colors ${
                  isActive
                    ? "text-[#FF5500]"
                    : "text-neutral-500 dark:text-[#737373] hover:text-[#0A0A0A] dark:hover:text-[#D4D4D4]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="active-rail-tab"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-2xl bg-[#FF5500]/10 dark:bg-[#FF5500]/15 border border-[#FF5500]/35 dark:border-[#FF5500]/45 shadow-[0_0_18px_-4px_rgba(255,85,0,0.3)] dark:shadow-[0_0_20px_-4px_rgba(255,85,0,0.45)]"
                  >
                    <span className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#FF5500] shadow-[0_0_8px_#FF5500]" />
                  </motion.span>
                )}
                <span className="relative z-10 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                  {item.badge != null && (
                    <span className="absolute -top-2 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FF5500] text-white dark:text-black text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Utility Buttons + Theme Toggle */}
        <div className="flex flex-col items-center gap-2.5">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              title={isDark ? "Switch to Studio White Light Mode" : "Switch to Carbon Dark Mode"}
              aria-label="Toggle color theme"
              className="w-10 h-10 rounded-full border border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#111111] text-neutral-600 dark:text-[#9A9A9A] hover:border-[#FF5500] hover:text-[#FF5500] flex items-center justify-center transition overflow-hidden"
            >
              <AnimatePresence mode="wait" initial={false}>
                {isDark ? (
                  <motion.span
                    key="sun"
                    initial={{ rotate: -45, opacity: 0, scale: 0.7 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: 45, opacity: 0, scale: 0.7 }}
                    transition={{ duration: 0.16 }}
                  >
                    <Sun className="w-4 h-4 text-[#FF8C38]" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="moon"
                    initial={{ rotate: 45, opacity: 0, scale: 0.7 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: -45, opacity: 0, scale: 0.7 }}
                    transition={{ duration: 0.16 }}
                  >
                    <Moon className="w-4 h-4 text-[#0A0A0A]" />
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          )}
          <button
            type="button"
            onClick={onSeedDemo}
            disabled={busyDemo}
            title="Load 6-Month Demo Data"
            className="w-10 h-10 rounded-full border border-neutral-200 dark:border-[#242424] text-neutral-500 dark:text-[#9A9A9A] hover:border-[#FF5500] hover:text-[#FF5500] flex items-center justify-center transition disabled:opacity-40"
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onResetDemo}
            disabled={busyDemo}
            title="Reset Local Data"
            className="w-10 h-10 rounded-full border border-neutral-200 dark:border-[#242424] text-neutral-500 dark:text-[#9A9A9A] hover:border-[#FF5500] hover:text-[#FF5500] flex items-center justify-center transition disabled:opacity-40"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Floating Rail */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-3 inset-x-4 z-50 bg-white/95 dark:bg-[#070707]/95 backdrop-blur-xl text-[#0A0A0A] dark:text-[#F5F5F5] rounded-2xl px-2 py-2 flex items-center justify-around shadow-2xl border border-neutral-200 dark:border-[#242424]"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              className={`relative px-3.5 py-2 rounded-xl flex items-center gap-1.5 text-xs font-medium ${
                isActive
                  ? "bg-[#FF5500]/10 dark:bg-[#FF5500]/15 border border-[#FF5500]/35 dark:border-[#FF5500]/45 text-[#FF5500]"
                  : "text-neutral-500 dark:text-[#737373]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="hidden sm:inline">{item.label}</span>
              {item.badge != null && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#FF5500] text-white dark:text-black text-[10px] font-bold">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            className="p-2 rounded-xl text-neutral-600 dark:text-[#9A9A9A] hover:text-[#FF5500]"
          >
            {isDark ? <Sun className="w-4 h-4 text-[#FF8C38]" /> : <Moon className="w-4 h-4" />}
          </button>
        )}
      </nav>
    </>
  );
};
