import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { api } from "../api/client";
import { AnalyticsSection } from "../components/AnalyticsSection";
import { BudgetChatWidget } from "../components/BudgetChatWidget";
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
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    const saved = localStorage.getItem("clearledger_theme");
    return saved === "light" ? "light" : "dark";
  });
  const isDark = theme === "dark";

  const handleToggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      localStorage.setItem("clearledger_theme", next);
      return next;
    });
  };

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
    <div className={isDark ? "dark" : ""}>
      <div className="relative min-h-screen flex bg-[#F5F5F7] dark:bg-[#050505] text-[#0A0A0A] dark:text-[#F5F5F5] transition-colors duration-200">
        {/* Micro-Dot Architectural Grid + Top-Left Ambient Solar Orange Glow */}
        <div
          className="pointer-events-none fixed inset-0 -z-10"
          style={{
            backgroundImage: isDark
              ? "radial-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px)"
              : "radial-gradient(rgba(10, 10, 10, 0.07) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div
          className="pointer-events-none fixed -top-32 -left-32 w-[620px] h-[620px] rounded-full blur-3xl -z-10"
          style={{
            background: isDark
              ? "radial-gradient(circle, rgba(255, 85, 0, 0.07) 0%, transparent 70%)"
              : "radial-gradient(circle, rgba(255, 85, 0, 0.06) 0%, transparent 70%)",
          }}
        />

        {/* Slim Left Sidebar */}
        <SidebarRail
          activeTab={activeTab}
          onChange={setActiveTab}
          needsReviewCount={needsReviewCount}
          unreadAlertsCount={unreadAlertsCount}
          onSeedDemo={handleSeedDemo}
          onResetDemo={handleResetDemo}
          busyDemo={busyDemo}
          onNavigateHome={onNavigate ? () => onNavigate("/") : undefined}
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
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
          <div className="carbon-card border-[#FF5500]/40 bg-orange-50 dark:bg-[#1A110C] p-3.5 text-xs text-[#FF5500] dark:text-[#FF8C38] font-medium">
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
                isDark={isDark}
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

      <BudgetChatWidget
        month={month}
        currency={currency}
        onBudgetsApplied={() => void refreshAll()}
      />
      </div>
    </div>
  );
};
