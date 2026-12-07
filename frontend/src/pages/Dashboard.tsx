import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { api } from "../api/client";
import { AnalyticsSection } from "../components/AnalyticsSection";
import { BudgetsModal } from "../components/BudgetsModal";
import { CommandBar } from "../components/CommandBar";
import { CsvImportPanel } from "../components/CsvImportPanel";
import { LedgerTable } from "../components/LedgerTable";
import { ManualTxModal } from "../components/ManualTxModal";
import { OverviewBento } from "../components/OverviewBento";
import { RulesAndAlertsPanel } from "../components/RulesAndAlertsPanel";
import { SidebarRail, type ActiveTab } from "../components/SidebarRail";
import type {
  AnalyticsSummary,
  AnomalyAlert,
  Budget,
  Category,
  HeatmapResponse,
  ImportBatch,
  MlStatusResponse,
  RecurringBillsResponse,
  Rule,
  Transaction,
  TrendsResponse,
} from "../types";

function currentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

const TAB_TITLES: Record<ActiveTab, string> = {
  overview: "Overview",
  analytics: "Analytics",
  ledger: "Ledger",
  import_rules: "Import & Rules",
};

interface DashboardProps {
  onNavigate?: (path: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const [month, setMonth] = useState<string>(currentYearMonth);
  const [dark, setDark] = useState<boolean>(() => localStorage.getItem("cl_theme") === "dark");
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");

  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [trends, setTrends] = useState<TrendsResponse | null>(null);
  const [heatmap, setHeatmap] = useState<HeatmapResponse | null>(null);
  const [recurring, setRecurring] = useState<RecurringBillsResponse | null>(null);
  const [mlStatus, setMlStatus] = useState<MlStatusResponse | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [alerts, setAlerts] = useState<AnomalyAlert[]>([]);

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [onlyNeedsReview, setOnlyNeedsReview] = useState<boolean>(false);
  const [budgetsOpen, setBudgetsOpen] = useState<boolean>(false);
  const [manualTxOpen, setManualTxOpen] = useState<boolean>(false);
  const [busyDemo, setBusyDemo] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add("dark");
      localStorage.setItem("cl_theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("cl_theme", "light");
    }
  }, [dark]);

  const refreshAll = useCallback(async () => {
    try {
      setLoadError(null);
      const [cats, budgs, sum, trd, hm, rec, mls, txs, bts, rls, alts] = await Promise.all([
        api.getCategories(),
        api.getBudgets(),
        api.getSummary(month),
        api.getTrends(6),
        api.getHeatmap(month),
        api.getRecurring(),
        api.getMlStatus(),
        api.getTransactions({
          month,
          category_id: selectedCategoryId,
          needs_review: onlyNeedsReview ? true : null,
          q: searchQuery,
        }),
        api.getBatches(),
        api.getRules(),
        api.getAlerts(),
      ]);
      setCategories(cats);
      setBudgets(budgs);
      setSummary(sum);
      setTrends(trd);
      setHeatmap(hm);
      setRecurring(rec);
      setMlStatus(mls);
      setTransactions(txs);
      setBatches(bts);
      setRules(rls);
      setAlerts(alts);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load ClearLedger data");
    }
  }, [month, selectedCategoryId, onlyNeedsReview, searchQuery]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleSeedDemo = async () => {
    setBusyDemo(true);
    try {
      const res = await api.seedDemo();
      setMonth(res.active_month);
      setSelectedCategoryId(null);
      setOnlyNeedsReview(false);
      await refreshAll();
    } finally {
      setBusyDemo(false);
    }
  };

  const handleResetDemo = async () => {
    setBusyDemo(true);
    try {
      await api.resetDemo();
      setSelectedCategoryId(null);
      setOnlyNeedsReview(false);
      await refreshAll();
    } finally {
      setBusyDemo(false);
    }
  };

  const handleChangeTxCategory = async (txId: number, catId: number) => {
    await api.patchTransactionCategory(txId, catId, false);
    await refreshAll();
  };

  const handleDeleteTx = async (txId: number) => {
    await api.deleteTransaction(txId);
    await refreshAll();
  };

  const handleCategoryBarSelect = (catId: number | null) => {
    setSelectedCategoryId(catId);
    if (catId !== null) {
      setActiveTab("ledger");
    }
  };

  const currency = summary?.currency ?? "INR";
  const needsReviewCount = summary?.needs_review_count ?? 0;
  const unreadAlertsCount = summary?.unread_alerts_count ?? 0;

  return (
    <div className="relative min-h-screen flex bg-[#EFF3F0] dark:bg-slate-950 text-[#0C1B18] dark:text-slate-100">
      {/* Subtle Multi-Tone Ambient Mesh Backdrop */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        {/* Top-left: Soft Viridian/Teal */}
        <div
          className="animate-aurora-a absolute -top-28 -left-20 w-[580px] h-[580px] rounded-full blur-3xl opacity-100 dark:opacity-25"
          style={{
            background: "radial-gradient(circle, rgba(13, 148, 136, 0.11) 0%, transparent 70%)",
          }}
        />
        {/* Top-right: Champagne Amber */}
        <div
          className="animate-aurora-b absolute top-1/4 -right-24 w-[540px] h-[540px] rounded-full blur-3xl opacity-100 dark:opacity-20"
          style={{
            background: "radial-gradient(circle, rgba(217, 119, 6, 0.08) 0%, transparent 70%)",
          }}
        />
        {/* Bottom-center: Cool Slate-Mint */}
        <div
          className="animate-aurora-c absolute -bottom-32 left-1/3 w-[620px] h-[480px] rounded-full blur-3xl opacity-100 dark:opacity-20"
          style={{
            background: "radial-gradient(circle, rgba(16, 185, 129, 0.09) 0%, transparent 75%)",
          }}
        />
      </div>

      {/* Slim Midnight Left Sidebar */}
      <SidebarRail
        activeTab={activeTab}
        onChange={setActiveTab}
        needsReviewCount={needsReviewCount}
        unreadAlertsCount={unreadAlertsCount}
        dark={dark}
        onToggleDark={() => setDark((d) => !d)}
        onSeedDemo={handleSeedDemo}
        onResetDemo={handleResetDemo}
        busyDemo={busyDemo}
        onNavigateHome={onNavigate ? () => onNavigate("/") : undefined}
      />

      {/* Main Fluid Workspace */}
      <div className="flex-1 min-w-0 px-4 sm:px-8 pb-24 md:pb-12 max-w-[1440px] mx-auto space-y-6">
        <CommandBar
          title={TAB_TITLES[activeTab]}
          month={month}
          onMonthChange={setMonth}
          currency={currency}
          unreadAlertsCount={unreadAlertsCount}
          onQuickLogged={() => void refreshAll()}
          onJumpToImport={() => setActiveTab("import_rules")}
          onJumpToAlerts={() => setActiveTab("import_rules")}
          onOpenManualTx={() => setManualTxOpen(true)}
          activeTab={activeTab}
        />

        {loadError && (
          <div className="warm-card border-[#E85A4F]/40 bg-[#FCE6E2]/70 p-3.5 text-xs text-[#E85A4F] font-medium">
            Backend connection issue: {loadError}
          </div>
        )}

        <AnimatePresence mode="wait">
          {activeTab === "overview" && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              <OverviewBento
                summary={summary}
                heatmap={heatmap}
                transactions={transactions}
                categories={categories}
                alerts={alerts}
                onOpenBudgets={() => setBudgetsOpen(true)}
                onTriaged={() => void refreshAll()}
                onRefreshAlerts={() => void refreshAll()}
                onOpenAnalytics={() => setActiveTab("analytics")}
              />
            </motion.div>
          )}

          {activeTab === "analytics" && (
            <motion.div
              key="analytics"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              <AnalyticsSection
                summary={summary}
                trends={trends}
                heatmap={heatmap}
                recurring={recurring}
                selectedCategoryId={selectedCategoryId}
                onSelectCategory={handleCategoryBarSelect}
              />
            </motion.div>
          )}

          {activeTab === "ledger" && (
            <motion.div
              key="ledger"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              <LedgerTable
                transactions={transactions}
                categories={categories}
                currency={currency}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                selectedCategoryId={selectedCategoryId}
                onSelectCategory={setSelectedCategoryId}
                onlyNeedsReview={onlyNeedsReview}
                onToggleNeedsReview={() => setOnlyNeedsReview((v) => !v)}
                onChangeCategory={(txId, catId) => void handleChangeTxCategory(txId, catId)}
                onDeleteTx={(txId) => void handleDeleteTx(txId)}
              />
            </motion.div>
          )}

          {activeTab === "import_rules" && (
            <motion.div
              key="import_rules"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-6"
            >
              <CsvImportPanel
                batches={batches}
                onImported={() => void refreshAll()}
                onSeedDemo={handleSeedDemo}
                busyDemo={busyDemo}
              />
              <RulesAndAlertsPanel
                rules={rules}
                alerts={alerts}
                categories={categories}
                mlStatus={mlStatus}
                currency={currency}
                onRefresh={() => void refreshAll()}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {budgetsOpen && (
        <BudgetsModal
          open={budgetsOpen}
          categories={categories}
          budgets={budgets}
          onClose={() => setBudgetsOpen(false)}
          onSaved={() => void refreshAll()}
        />
      )}

      {manualTxOpen && (
        <ManualTxModal
          open={manualTxOpen}
          categories={categories}
          onClose={() => setManualTxOpen(false)}
          onCreated={() => void refreshAll()}
        />
      )}
    </div>
  );
};
