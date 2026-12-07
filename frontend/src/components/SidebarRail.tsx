import React from "react";
import { motion } from "framer-motion";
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
  dark: boolean;
  onToggleDark: () => void;
  onSeedDemo: () => void;
  onResetDemo: () => void;
  busyDemo: boolean;
  onNavigateHome?: () => void;
}

export const SidebarRail: React.FC<SidebarRailProps> = ({
  activeTab,
  onChange,
  needsReviewCount,
  unreadAlertsCount,
  dark,
  onToggleDark,
  onSeedDemo,
  onResetDemo,
  busyDemo,
  onNavigateHome,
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
      {/* Desktop Slim Deep Forest Left Rail */}
      <aside className="hidden md:flex md:flex-col md:items-center md:justify-between w-20 shrink-0 bg-[#0C1B18] text-white py-6 px-2 sticky top-0 h-screen z-40 shadow-[8px_0_30px_-10px_rgba(12,27,24,0.32)]">
        {/* Top Monogram (Returns to / Landing Page) */}
        <button
          type="button"
          onClick={() => (onNavigateHome ? onNavigateHome() : onChange("overview"))}
          className="h-11 w-11 rounded-2xl bg-gradient-to-br from-[#0D9488] to-[#10B981] text-white flex items-center justify-center font-extrabold text-sm tracking-tight shadow-[0_8px_22px_-4px_rgba(16,185,129,0.5)] hover:scale-105 transition"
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
                  isActive ? "text-[#0C1B18]" : "text-slate-400 hover:text-white"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="active-rail-tab"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-2xl bg-[#EFF3F0] shadow-[0_6px_18px_-4px_rgba(239,243,240,0.4)]"
                  >
                    <span className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#F59E0B] shadow-[0_0_8px_#F59E0B]" />
                  </motion.span>
                )}
                <span className="relative z-10 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                  {item.badge != null && (
                    <span className="absolute -top-2 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-[#D97706] to-[#EA580C] text-white text-[9px] font-bold flex items-center justify-center tabular-nums shadow">
                      {item.badge}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Actions */}
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={onSeedDemo}
            disabled={busyDemo}
            title="Load 90-Day Demo Data"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-[#152C27] text-[#10B981] flex items-center justify-center transition disabled:opacity-40"
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onResetDemo}
            disabled={busyDemo}
            title="Reset Local Data"
            className="w-10 h-10 rounded-xl bg-white/5 hover:bg-[#152C27] text-slate-400 hover:text-amber-300 flex items-center justify-center transition disabled:opacity-40"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleDark}
            title="Toggle Light / Dark"
            className="w-10 h-10 rounded-xl bg-white/5 hover:bg-[#152C27] text-slate-300 flex items-center justify-center transition"
          >
            {dark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Floating Rail */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-3 inset-x-4 z-50 bg-[#0C1B18] text-white rounded-2xl px-2 py-2 flex items-center justify-around shadow-2xl border border-white/10"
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
                isActive ? "bg-[#EFF3F0] text-[#0C1B18]" : "text-slate-300"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="hidden sm:inline">{item.label}</span>
              {item.badge != null && (
                <span className="px-1.5 py-0.2 rounded-full bg-gradient-to-r from-[#D97706] to-[#EA580C] text-white text-[10px] font-bold">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
};
