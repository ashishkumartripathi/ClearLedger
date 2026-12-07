import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { api } from "../api/client";
import { AnalyticsSection } from "../components/AnalyticsSection";
import { BudgetsModal } from "../components/BudgetsModal";
import { CommandBar } from "../components/CommandBar";
import { CsvImportPanel } from "../components/CsvImportPanel";
import { LedgerTable } from "../components/LedgerTable";
import { MorningHeader } from "../components/MorningHeader";
import { CalmAlertsFeed, RulesAndAlertsPanel } from "../components/RulesAndAlertsPanel";
import { TabDock, type ActiveTab } from "../components/TabDock";
import { TriageDeck } from "../components/TriageDeck";
import type {
  AnalyticsSummary,
  AnomalyAlert,
  Budget,
  Category,
  HeatmapResponse,
  ImportBatch,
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

export const Dashboard: React.FC = () => {
  const [month, setMonth] = useState<string>(currentYearMonth);
  // Light-first luxury theme by default
  const [dark, setDark] = useState<boolean>(() => localStorage.getItem("cl_theme") === "dark");
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");

  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [trends, setTrends] = useState<TrendsResponse | null>(null);
  const [heatmap, setHeatmap] = useState<HeatmapResponse | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [alerts, setAlerts] = useState<AnomalyAlert[]>([]);

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [onlyNeedsReview, setOnlyNeedsReview] = useState<boolean>(false);
  const [budgetsOpen, setBudgetsOpen] = useState<boolean>(false);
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
      const [cats, budgs, sum, trd, hm, txs, bts, rls, alts] = await Promise.all([
        api.getCategories(),
        api.getBudgets(),
        api.getSummary(month),
        api.getTrends(6),
        api.getHeatmap(month),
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
    <div className="relative min-h-screen text-slate-900 dark:text-slate-100 pb-12">
      {/* Ambient Mesh Backdrop ("Porcelain Glass & Ambient Aurora") */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#F5F7FB] dark:bg-slate-950">
        {/* Top-left: Soft Indigo/Periwinkle */}
        <div
          className="animate-aurora-a absolute -top-32 -left-28 w-[620px] h-[620px] rounded-full blur-3xl opacity-100 dark:opacity-45"
          style={{
            background: "radial-gradient(circle, rgba(99, 102, 241, 0.14) 0%, transparent 70%)",
          }}
        />
        {/* Top-right: Seafoam Mint/Teal */}
        <div
          className="animate-aurora-b absolute -top-24 -right-24 w-[600px] h-[600px] rounded-full blur-3xl opacity-100 dark:opacity-45"
          style={{
            background: "radial-gradient(circle, rgba(20, 184, 166, 0.13) 0%, transparent 70%)",
          }}
        />
        {/* Bottom-center: Warm Apricot/Rose-Gold */}
        <div
          className="animate-aurora-c absolute -bottom-40 left-1/3 w-[680px] h-[520px] rounded-full blur-3xl opacity-100 dark:opacity-40"
          style={{
            background:
              "radial-gradient(circle, rgba(251, 146, 60, 0.11) 0%, rgba(244, 114, 182, 0.08) 45%, transparent 75%)",
          }}
        />
      </div>

      <CommandBar
        month={month}
        onMonthChange={setMonth}
        currency={currency}
        dark={dark}
        onToggleDark={() => setDark((d) => !d)}
        onQuickLogged={() => void refreshAll()}
        onSeedDemo={handleSeedDemo}
        onResetDemo={handleResetDemo}
        busyDemo={busyDemo}
      />

      <div className="mt-5">
        <TabDock
          activeTab={activeTab}
          onChange={setActiveTab}
          needsReviewCount={needsReviewCount}
          unreadAlertsCount={unreadAlertsCount}
        />
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 mt-6 space-y-6">
        {loadError && (
          <div className="glass-card border-rose-300/70 bg-rose-50/70 dark:bg-rose-950/40 p-3.5 text-xs text-rose-700 dark:text-rose-300">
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
              className="space-y-6"
            >
              <MorningHeader
                summary={summary}
                onJumpToReview={() => {
                  if (needsReviewCount > 0) {
                    setActiveTab("overview");
                  } else {
                    setOnlyNeedsReview(false);
                    setActiveTab("ledger");
                  }
                }}
                onJumpToAlerts={() => setActiveTab("import_rules")}
                onOpenBudgets={() => setBudgetsOpen(true)}
              />

              <TriageDeck
                transactions={transactions}
                categories={categories}
                currency={currency}
                onTriaged={() => void refreshAll()}
              />

              <CalmAlertsFeed
                alerts={alerts}
                currency={currency}
                onRefresh={() => void refreshAll()}
                limit={3}
                title="Calm Alerts Preview"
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
                currency={currency}
                onRefresh={() => void refreshAll()}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {budgetsOpen && (
        <BudgetsModal
          open={budgetsOpen}
          categories={categories}
          budgets={budgets}
          onClose={() => setBudgetsOpen(false)}
          onSaved={() => void refreshAll()}
        />
      )}
    </div>
  );
};
