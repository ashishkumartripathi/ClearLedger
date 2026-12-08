import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, MessageCircle, Send, Settings2, Sparkles, X } from "lucide-react";
import { api, formatMoney } from "../api/client";
import type {
  BudgetChatResponse,
  ChatStatusResponse,
  ChatTurn,
  ProposedBudgetItem,
  ProviderChoice,
} from "../types";

interface BudgetChatWidgetProps {
  month: string;
  currency: string;
  onBudgetsApplied: () => void;
}

interface FeedMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  engineUsed?: string;
  needsAiSetup?: boolean;
  proposedBudgets?: ProposedBudgetItem[];
  followUpPrompts?: string[];
  applied?: boolean;
}

const STARTER_PROMPTS = [
  "Build a 50/30/20 budget",
  "How can I save ₹5,000 this month?",
  "Check my budget pace",
  "Review recurring bills",
];

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, j) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={j} className="font-semibold text-[#0A0A0A] dark:text-white">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={j}>{part}</span>
    )
  );
}

function renderFormattedText(text: string) {
  return text.split("\n").map((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      return (
        <div key={i} className={`flex items-start gap-1.5 ${i > 0 ? "mt-1" : ""}`}>
          <span className="text-[#FF5500] mt-0.5">•</span>
          <span>{renderInlineBold(trimmed.slice(2))}</span>
        </div>
      );
    }
    return (
      <p key={i} className={i > 0 ? "mt-1.5" : ""}>
        {renderInlineBold(line)}
      </p>
    );
  });
}

function providerDisplayName(code: string): string {
  switch (code) {
    case "gemini":
      return "Gemini";
    case "groq":
      return "Groq";
    case "openai":
      return "OpenAI";
    case "openrouter":
      return "OpenRouter";
    case "ollama":
      return "Ollama";
    default:
      return "Offline · Connect AI";
  }
}

export const BudgetChatWidget: React.FC<BudgetChatWidgetProps> = ({
  month,
  currency,
  onBudgetsApplied,
}) => {
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rememberDevice, setRememberDevice] = useState<boolean>(
    () => localStorage.getItem("cl_chat_remember") === "true"
  );
  const [provider, setProvider] = useState<ProviderChoice>(
    () =>
      (localStorage.getItem("cl_chat_provider") as ProviderChoice) ||
      (sessionStorage.getItem("cl_chat_provider") as ProviderChoice) ||
      "auto"
  );
  const [apiKey, setApiKey] = useState<string>(
    () =>
      localStorage.getItem("cl_chat_apikey") ||
      sessionStorage.getItem("cl_chat_apikey") ||
      ""
  );
  const [status, setStatus] = useState<ChatStatusResponse | null>(null);
  const [testingStatus, setTestingStatus] = useState(false);
  const [messages, setMessages] = useState<FeedMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [lastEngine, setLastEngine] = useState<string>("local_planner");
  const bottomRef = useRef<HTMLDivElement>(null);

  const persistCredentials = useCallback(
    (prov: ProviderChoice, key: string, remember: boolean) => {
      localStorage.setItem("cl_chat_remember", String(remember));
      if (remember) {
        localStorage.setItem("cl_chat_provider", prov);
        if (key) localStorage.setItem("cl_chat_apikey", key);
        else localStorage.removeItem("cl_chat_apikey");
      } else {
        localStorage.removeItem("cl_chat_provider");
        localStorage.removeItem("cl_chat_apikey");
      }
      sessionStorage.setItem("cl_chat_provider", prov);
      if (key) sessionStorage.setItem("cl_chat_apikey", key);
      else sessionStorage.removeItem("cl_chat_apikey");
    },
    []
  );

  const refreshStatus = useCallback(
    async (prov: ProviderChoice, key: string) => {
      setTestingStatus(true);
      try {
        const res = await api.chatStatus({
          provider: prov,
          api_key: key.trim() || null,
        });
        setStatus(res);
        setLastEngine(res.ai_connected ? res.active_provider : "local_planner");
      } catch {
        // Keep current status on transient network errors
      } finally {
        setTestingStatus(false);
      }
    },
    []
  );

  useEffect(() => {
    void refreshStatus(provider, apiKey);
    // Run on mount to detect .env keys or local Ollama
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open, loading]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: FeedMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    const history: ChatTurn[] = messages.slice(-12).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res: BudgetChatResponse = await api.chatBudget({
        message: trimmed,
        month,
        history,
        provider,
        api_key: apiKey.trim() || null,
      });
      setLastEngine(res.engine_used);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.reply,
          engineUsed: res.engine_used,
          needsAiSetup: res.needs_ai_setup,
          proposedBudgets: res.proposed_budgets,
          followUpPrompts: res.follow_up_prompts,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error ? err.message : "Could not reach budget planner.",
          engineUsed: "local_planner",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleApplyPlan = async (msgId: string, proposals: ProposedBudgetItem[]) => {
    setApplyingId(msgId);
    try {
      await api.bulkBudgets(
        proposals.map((p) => ({
          category_id: p.category_id,
          monthly_limit: p.suggested_limit,
        }))
      );
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, applied: true } : m))
      );
      onBudgetsApplied();
    } finally {
      setApplyingId(null);
    }
  };

  const activeProviderCode =
    lastEngine !== "local_planner"
      ? lastEngine
      : status?.ai_connected
      ? status.active_provider
      : "local";
  const isAiLive = activeProviderCode !== "local" && activeProviderCode !== "local_planner";
  const engineLabel = providerDisplayName(activeProviderCode);

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="mb-3 w-[400px] max-w-[calc(100vw-2rem)] h-[580px] max-h-[calc(100vh-6rem)] bg-white/95 dark:bg-[#0A0A0A]/95 backdrop-blur-2xl border border-neutral-200 dark:border-[#262626] rounded-2xl shadow-[0_24px_64px_-12px_rgba(0,0,0,0.22)] dark:shadow-[0_24px_64px_-12px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden text-[#0A0A0A] dark:text-[#F5F5F5]"
          >
            {/* Header */}
            <div className="shrink-0 px-4 py-3 border-b border-neutral-200 dark:border-[#242424] flex items-center justify-between gap-2 bg-[#FAFAFA] dark:bg-[#0E0E0E]/90">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    isAiLive
                      ? "bg-[#FF5500] shadow-[0_0_8px_#FF5500]"
                      : "bg-neutral-400 dark:bg-neutral-600"
                  }`}
                />
                <span className="text-sm font-semibold text-[#0A0A0A] dark:text-white truncate">
                  Budget AI
                </span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen((s) => !s)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border transition shrink-0 ${
                    isAiLive
                      ? "bg-[#FF5500]/10 border-[#FF5500]/35 text-[#FF5500] dark:text-[#FF8C38]"
                      : "bg-neutral-100 dark:bg-[#161616] border-neutral-200 dark:border-[#2A2A2A] text-neutral-600 dark:text-[#9A9A9A] hover:border-[#FF5500]"
                  }`}
                >
                  {engineLabel}
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSettingsOpen((s) => !s)}
                  title="AI Provider Settings"
                  className={`p-1.5 rounded-full border transition ${
                    settingsOpen
                      ? "border-[#FF5500] text-[#FF5500] bg-[#FF5500]/10"
                      : "border-neutral-200 dark:border-[#262626] text-neutral-500 dark:text-[#9A9A9A] hover:text-[#0A0A0A] dark:hover:text-white"
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-full border border-neutral-200 dark:border-[#262626] text-neutral-500 dark:text-[#9A9A9A] hover:border-[#FF5500] hover:text-[#FF5500] transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Inline BYOK Provider Settings */}
            <AnimatePresence>
              {settingsOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="shrink-0 overflow-hidden border-b border-neutral-200 dark:border-[#242424] bg-[#F5F5F7] dark:bg-[#111111]"
                >
                  <div className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-neutral-700 dark:text-[#D4D4D4]">
                        AI Provider
                      </span>
                      <select
                        value={provider}
                        onChange={(e) => {
                          const next = e.target.value as ProviderChoice;
                          setProvider(next);
                          persistCredentials(next, apiKey, rememberDevice);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-neutral-300 dark:border-[#262626] bg-white dark:bg-[#050505] text-[#0A0A0A] dark:text-[#F5F5F5] text-xs dark:[color-scheme:dark]"
                      >
                        <option value="auto">Auto (Env / Key / Ollama)</option>
                        <option value="gemini">Gemini 2.5 Flash (Free tier)</option>
                        <option value="groq">Groq Llama 3.3 70B (Free tier)</option>
                        <option value="openai">OpenAI (GPT-4o-mini)</option>
                        <option value="openrouter">OpenRouter</option>
                        <option value="ollama">Local Ollama</option>
                        <option value="local">Offline Local Planner</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-neutral-500 dark:text-[#9A9A9A]">
                        API Key (never sent to ClearLedger DB)
                      </label>
                      <input
                        type="password"
                        value={apiKey}
                        onChange={(e) => {
                          const nextKey = e.target.value;
                          setApiKey(nextKey);
                          persistCredentials(provider, nextKey, rememberDevice);
                        }}
                        placeholder="Paste Gemini / Groq / OpenAI key..."
                        className="w-full px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-[#262626] bg-white dark:bg-[#050505] text-[#0A0A0A] dark:text-white text-xs placeholder:text-neutral-400 dark:placeholder:text-[#737373] focus:outline-none focus:border-[#FF5500]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <label className="flex items-center gap-1.5 text-[11px] text-neutral-600 dark:text-[#9A9A9A] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rememberDevice}
                          onChange={(e) => {
                            const nextRem = e.target.checked;
                            setRememberDevice(nextRem);
                            persistCredentials(provider, apiKey, nextRem);
                          }}
                          className="accent-[#FF5500] rounded"
                        />
                        Remember on this device
                      </label>
                      <button
                        type="button"
                        disabled={testingStatus}
                        onClick={() => {
                          persistCredentials(provider, apiKey, rememberDevice);
                          void refreshStatus(provider, apiKey);
                        }}
                        className="px-3 py-1 rounded-full bg-[#FF5500] hover:bg-[#FF6B1A] text-white dark:text-black font-semibold text-[11px] transition disabled:opacity-50"
                      >
                        {testingStatus ? "Checking..." : "Save & Test"}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Message Feed */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 text-xs">
              {messages.length === 0 ? (
                <div className="space-y-3 pt-2">
                  <div className="rounded-2xl bg-[#F5F5F7] dark:bg-[#141414] border border-neutral-200 dark:border-[#242424] p-3.5 text-neutral-700 dark:text-[#D4D4D4] leading-relaxed">
                    <div className="flex items-center gap-1.5 font-semibold text-[#0A0A0A] dark:text-white mb-1">
                      <Sparkles className="w-3.5 h-3.5 text-[#FF5500]" />
                      Grounded in your {month} ledger
                    </div>
                    Ask anything — from buying a PS5 without hurting essentials, to building a
                    50/30/20 budget or auditing recurring bills.
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="px-3 py-1.5 rounded-full bg-[#F5F5F7] dark:bg-[#141414] border border-neutral-200 dark:border-[#262626] hover:border-[#FF5500] hover:text-[#FF5500] dark:hover:text-[#FF8C38] text-neutral-700 dark:text-[#D4D4D4] text-[11px] font-medium transition text-left"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isLastAssistant =
                    msg.role === "assistant" && idx === messages.length - 1;
                  return (
                    <div key={msg.id} className="space-y-2">
                      <div
                        className={`flex ${
                          msg.role === "user" ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div
                          className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 leading-relaxed tabular-nums ${
                            msg.role === "user"
                              ? "bg-[#FF5500] text-white dark:text-black font-medium"
                              : "bg-[#F5F5F7] dark:bg-[#141414] border border-neutral-200 dark:border-[#242424] text-neutral-800 dark:text-[#E5E5E5]"
                          }`}
                        >
                          {renderFormattedText(msg.content)}

                          {msg.needsAiSetup && (
                            <button
                              type="button"
                              onClick={() => setSettingsOpen(true)}
                              className="mt-2.5 px-3 py-1 rounded-full bg-[#FF5500]/10 border border-[#FF5500]/35 text-[#FF5500] dark:text-[#FF8C38] text-[11px] font-semibold hover:bg-[#FF5500]/20 transition"
                            >
                              Connect free Gemini or Groq key →
                            </button>
                          )}

                          {/* Interactive Proposed Budget Plan Card */}
                          {msg.proposedBudgets && msg.proposedBudgets.length > 0 && (
                            <div className="mt-3 rounded-xl bg-white dark:bg-[#0B0B0B] border border-neutral-200 dark:border-[#262626] p-3 space-y-2.5">
                              <div className="text-[10px] font-mono uppercase tracking-wider text-[#FF5500] dark:text-[#FF8C38] font-semibold">
                                Proposed Monthly Limits
                              </div>
                              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                                {msg.proposedBudgets.map((p) => (
                                  <div
                                    key={p.category_id}
                                    className="flex items-center justify-between gap-2 text-[11px] border-b border-neutral-100 dark:border-[#1E1E1E] pb-1 last:border-b-0"
                                  >
                                    <span className="text-neutral-700 dark:text-[#D4D4D4] truncate">
                                      {p.category_name}
                                    </span>
                                    <span className="font-mono tabular-nums shrink-0">
                                      <span className="text-neutral-400 dark:text-[#737373]">
                                        {p.current_limit != null
                                          ? formatMoney(p.current_limit, currency)
                                          : "—"}
                                      </span>{" "}
                                      <span className="text-neutral-400 dark:text-[#737373]">
                                        →
                                      </span>{" "}
                                      <strong className="text-[#FF5500] dark:text-[#FF8C38]">
                                        {formatMoney(p.suggested_limit, currency)}
                                      </strong>
                                    </span>
                                  </div>
                                ))}
                              </div>

                              <button
                                type="button"
                                disabled={msg.applied || applyingId === msg.id}
                                onClick={() =>
                                  void handleApplyPlan(msg.id, msg.proposedBudgets!)
                                }
                                className={`w-full py-1.5 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
                                  msg.applied
                                    ? "bg-neutral-200 dark:bg-[#242424] text-[#FF5500] dark:text-[#FF8C38]"
                                    : "bg-[#FF5500] hover:bg-[#FF6B1A] text-white dark:text-black shadow-[0_0_18px_-4px_rgba(255,85,0,0.45)]"
                                }`}
                              >
                                {msg.applied ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" /> Applied ✓
                                  </>
                                ) : applyingId === msg.id ? (
                                  "Applying..."
                                ) : (
                                  "Apply Plan to Budgets"
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Follow-up prompt chips */}
                      {isLastAssistant &&
                        msg.followUpPrompts &&
                        msg.followUpPrompts.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pl-1">
                            {msg.followUpPrompts.map((fp) => (
                              <button
                                key={fp}
                                type="button"
                                onClick={() => void sendMessage(fp)}
                                className="px-2.5 py-1 rounded-full bg-[#F5F5F7] dark:bg-[#141414] border border-neutral-200 dark:border-[#262626] hover:border-[#FF5500] text-[10px] text-neutral-600 dark:text-[#9A9A9A] hover:text-[#FF5500] dark:hover:text-[#FF8C38] transition"
                              >
                                {fp}
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  );
                })
              )}

              {loading && (
                <div className="flex justify-start">
                  <div className="rounded-2xl bg-[#F5F5F7] dark:bg-[#141414] border border-neutral-200 dark:border-[#242424] px-3.5 py-2 text-neutral-500 dark:text-[#9A9A9A] font-mono text-[11px]">
                    Thinking with your ledger...
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input Bar & Disclaimer */}
            <div className="shrink-0 p-3 border-t border-neutral-200 dark:border-[#242424] bg-[#FAFAFA] dark:bg-[#0E0E0E]/90 space-y-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(input);
                }}
                className="flex items-center gap-2 rounded-full bg-white dark:bg-[#050505] border border-neutral-300 dark:border-[#262626] focus-within:border-[#FF5500] px-3 py-1.5 transition"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask anything about your money or goals..."
                  className="flex-1 bg-transparent text-xs text-[#0A0A0A] dark:text-white placeholder:text-neutral-400 dark:placeholder:text-[#737373] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="p-1.5 rounded-full bg-[#FF5500] hover:bg-[#FF6B1A] text-white dark:text-black disabled:opacity-40 transition"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
              <p className="text-[10px] text-center text-neutral-500 dark:text-[#737373]">
                Informational budgeting tool based on your local data — not financial advice.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Launcher Pill */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="px-4 py-2.5 rounded-full bg-white/95 dark:bg-[#0E0E0E]/95 border border-[#FF5500]/50 shadow-[0_8px_24px_-4px_rgba(255,85,0,0.28)] dark:shadow-[0_0_24px_-4px_rgba(255,85,0,0.45)] hover:border-[#FF5500] text-[#0A0A0A] dark:text-white text-xs font-semibold flex items-center gap-2 transition"
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF5500] opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF5500]" />
        </span>
        <MessageCircle className="w-4 h-4 text-[#FF5500]" />
        <span>Budget AI</span>
      </button>
    </div>
  );
};
