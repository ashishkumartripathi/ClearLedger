import React from "react";
import { motion } from "framer-motion";
import {
  BarChart3,
  FolderKanban,
  LayoutDashboard,
  ListOrdered,
  RotateCcw,
  Sparkles,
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
      {/* Desktop Slim Obsidian Left Rail */}
      <aside className="hidden md:flex md:flex-col md:items-center md:justify-between w-20 shrink-0 bg-[#0A0A0A] border-r border-[#262625] text-[#F5F5F5] py-6 px-2 sticky top-0 h-screen z-40">
        {/* Top CL Serif Monogram */}
        <button
          type="button"
          onClick={() => (onNavigateHome ? onNavigateHome() : onChange("overview"))}
          className="h-11 w-11 rounded-xl bg-[#141414] border border-[#2B2B2B] hover:border-[#EFD395] text-[#EFD395] font-serif italic font-semibold text-lg flex items-center justify-center tracking-tight transition"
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
                  isActive ? "text-[#EFD395]" : "text-[#777674] hover:text-[#D1D1D1]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="active-rail-tab"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-2xl bg-[#262625] border border-[#434343]"
                  >
                    <span className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#EFD395] shadow-[0_0_8px_#EFD395]" />
                  </motion.span>
                )}
                <span className="relative z-10 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                  {item.badge != null && (
                    <span className="absolute -top-2 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EFD395] text-[#131313] text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Hairline Utility Buttons */}
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={onSeedDemo}
            disabled={busyDemo}
            title="Load 6-Month Demo Data"
            className="w-10 h-10 rounded-full border border-[#2B2B2B] text-[#A4A4A4] hover:border-[#EFD395] hover:text-[#EFD395] flex items-center justify-center transition disabled:opacity-40"
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onResetDemo}
            disabled={busyDemo}
            title="Reset Local Data"
            className="w-10 h-10 rounded-full border border-[#2B2B2B] text-[#A4A4A4] hover:border-[#EFD395] hover:text-[#EFD395] flex items-center justify-center transition disabled:opacity-40"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Floating Rail */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-3 inset-x-4 z-50 bg-[#0A0A0A]/95 backdrop-blur-xl text-[#F5F5F5] rounded-2xl px-2 py-2 flex items-center justify-around shadow-2xl border border-[#2B2B2B]"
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
                  ? "bg-[#262625] border border-[#434343] text-[#EFD395]"
                  : "text-[#777674]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="hidden sm:inline">{item.label}</span>
              {item.badge != null && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#EFD395] text-[#131313] text-[10px] font-bold">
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
