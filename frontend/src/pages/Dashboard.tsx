import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { AnalyticsSection } from "../components/AnalyticsSection";
import { BudgetsModal } from "../components/BudgetsModal";
import { CommandBar } from "../components/CommandBar";
import { CsvImportPanel } from "../components/CsvImportPanel";
import { LedgerTable } from "../components/LedgerTable";
import { MorningHeader } from "../components/MorningHeader";
import { RulesAndAlertsPanel } from "../components/RulesAndAlertsPanel";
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
  const [dark, setDark] = useState<boolean>(() => localStorage.getItem("cl_theme") === "dark");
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

  const triageRef = useRef<HTMLDivElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);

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

  const currency = summary?.currency ?? "INR";

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {loadError && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300">
            Backend connection issue: {loadError}
          </div>
        )}

        <MorningHeader
          summary={summary}
          onJumpToReview={() => triageRef.current?.scrollIntoView({ behavior: "smooth" })}
          onJumpToAlerts={() => alertsRef.current?.scrollIntoView({ behavior: "smooth" })}
          onOpenBudgets={() => setBudgetsOpen(true)}
        />

        <div ref={triageRef}>
          <TriageDeckWrapper
            transactions={transactions}
            categories={categories}
            currency={currency}
            onTriaged={() => void refreshAll()}
          />
        </div>

        <AnalyticsSection
          summary={summary}
          trends={trends}
          heatmap={heatmap}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={setSelectedCategoryId}
        />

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

        <CsvImportPanel
          batches={batches}
          onImported={() => void refreshAll()}
          onSeedDemo={handleSeedDemo}
          busyDemo={busyDemo}
        />

        <div ref={alertsRef}>
          <RulesAndAlertsPanel
            rules={rules}
            alerts={alerts}
            categories={categories}
            currency={currency}
            onRefresh={() => void refreshAll()}
          />
        </div>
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

// Local wrapper importing TriageDeck cleanly
import { TriageDeck } from "../components/TriageDeck";

const TriageDeckWrapper: React.FC<{
  transactions: Transaction[];
  categories: Category[];
  currency: string;
  onTriaged: () => void;
}> = (props) => <TriageDeck {...props} />;
