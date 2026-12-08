import json
import os
import re
from decimal import Decimal
from pathlib import Path
from typing import Optional

import httpx
from dotenv import load_dotenv
from sqlalchemy.orm import Session

from app.models import Budget, Category, Transaction
from app.services.analytics import (
    get_analytics_summary,
    get_analytics_trends,
    get_recurring_bills,
)

# Load backend/.env if present without overriding existing process env vars
_BACKEND_ENV = Path(__file__).resolve().parent.parent.parent / ".env"
if _BACKEND_ENV.exists():
    load_dotenv(dotenv_path=_BACKEND_ENV, override=False)

CHAT_DISCLAIMER = (
    "Informational budget planning based on your local ledger — not financial advice."
)


def build_budget_context(db: Session, user_id: int, month: str) -> dict:
    """Build an exact, grounded financial snapshot from SQLite/Decimal queries."""
    summary = get_analytics_summary(db, user_id, month)
    recurring = get_recurring_bills(db, user_id)
    trends = get_analytics_trends(db, user_id, months_count=3)

    all_cats = (
        db.query(Category)
        .filter((Category.user_id.is_(None)) | (Category.user_id == user_id))
        .order_by(Category.id.asc())
        .all()
    )
    cat_name_map = {c.id: c.name for c in all_cats}
    budgets = {
        b.category_id: float(Decimal(str(b.monthly_limit)).quantize(Decimal("0.01")))
        for b in db.query(Budget).filter(Budget.user_id == user_id).all()
    }
    status_by_id = {c["category_id"]: c for c in summary["categories"]}

    category_breakdown = []
    for cat in all_cats:
        if cat.slug in {"income", "uncategorized"}:
            continue
        st = status_by_id.get(cat.id)
        spent = float(st["spent"]) if st else 0.0
        limit = float(st["monthly_limit"]) if st else budgets.get(cat.id, 0.0)
        util_pct = round((spent / limit) * 100, 1) if limit > 0 else 0.0
        category_breakdown.append(
            {
                "category_id": cat.id,
                "slug": cat.slug,
                "category_name": cat.name,
                "group_type": cat.group_type,
                "spent": round(spent, 2),
                "monthly_limit": round(limit, 2),
                "utilization_pct": util_pct,
                "status": st["status"] if st else "unbudgeted",
            }
        )

    wants = sorted(
        [c for c in category_breakdown if c["group_type"] == "wants"],
        key=lambda x: x["spent"],
        reverse=True,
    )

    # Top 10 recent transactions
    recent_txs = (
        db.query(Transaction)
        .filter(Transaction.user_id == user_id)
        .order_by(Transaction.tx_date.desc(), Transaction.id.desc())
        .limit(10)
        .all()
    )
    recent_list = [
        {
            "date": tx.tx_date.isoformat(),
            "merchant": tx.clean_merchant,
            "amount": float(Decimal(str(tx.amount)).quantize(Decimal("0.01"))),
            "direction": tx.direction,
            "category": cat_name_map.get(tx.category_id, "Uncategorized"),
        }
        for tx in recent_txs
    ]

    # 3-month average income & spending
    trend_months = trends.get("months", [])
    active_months = [m for m in trend_months if float(m["total_spent"]) > 0 or float(m["total_income"]) > 0]
    divisor = len(active_months) or 1
    avg_3m_income = round(sum(float(m["total_income"]) for m in active_months) / divisor, 2)
    avg_3m_spent = round(sum(float(m["total_spent"]) for m in active_months) / divisor, 2)
    avg_3m_surplus = round(avg_3m_income - avg_3m_spent, 2)

    return {
        "month": summary["month"],
        "currency": summary["currency"],
        "total_income": float(summary["total_income"]),
        "total_spent": float(summary["total_spent"]),
        "net_balance": float(summary["net_cashflow"]),
        "total_budget": float(summary["total_budget"]),
        "safe_to_spend_today": float(summary["safe_to_spend_today"]),
        "month_elapsed_pct": round(float(summary["month_elapsed_pct"]) * 100, 1),
        "days_remaining": summary["days_remaining"],
        "unread_alerts_count": summary["unread_alerts_count"],
        "needs_review_count": summary["needs_review_count"],
        "avg_3m_income": avg_3m_income,
        "avg_3m_spent": avg_3m_spent,
        "avg_3m_surplus": avg_3m_surplus,
        "categories": category_breakdown,
        "top_wants": wants[:3],
        "recent_transactions": recent_list,
        "recurring_commitments": [
            {
                "merchant": r["merchant"],
                "avg_amount": float(r["avg_amount"]),
                "cadence_days": r["cadence_days"],
            }
            for r in recurring["items"]
        ],
        "monthly_commitment_total": float(recurring["monthly_commitment_total"]),
    }


def _extract_target_amount(text: str) -> Optional[float]:
    """Extract only explicit currency expressions or standalone numbers >= 100 (ignores 'PS5', 'iPhone 15')."""
    currency_match = re.search(
        r"(?:₹|\$|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)",
        text,
        re.IGNORECASE,
    )
    if currency_match:
        try:
            val = float(currency_match.group(1).replace(",", ""))
            if val > 0:
                return val
        except ValueError:
            pass

    for m in re.finditer(r"(?<![A-Za-z0-9])(\d[\d,]*(?:\.\d{1,2})?)(?![A-Za-z0-9])", text):
        try:
            val = float(m.group(1).replace(",", ""))
            if val >= 100.0:
                return val
        except ValueError:
            continue
    return None


def _local_smart_planner(message: str, ctx: dict) -> dict:
    msg_low = message.lower()
    income = ctx["total_income"]
    spent = ctx["total_spent"]
    budget = ctx["total_budget"]
    elapsed = ctx["month_elapsed_pct"]
    cats = ctx["categories"]
    wants = [c for c in cats if c["group_type"] == "wants"]
    needs = [c for c in cats if c["group_type"] == "needs"]

    # 1. 50/30/20 Budget Plan
    if any(k in msg_low for k in ("50/30/20", "50 30 20", "allocate", "build a", "budget plan")):
        base_income = income if income > 0 else max(spent, budget, 50000.0)
        needs_pool = round(base_income * 0.50, 2)
        wants_pool = round(base_income * 0.30, 2)
        savings_pool = round(base_income * 0.20, 2)

        proposed = []
        needs_weight_sum = sum(max(c["spent"], 1000.0) for c in needs) or 1.0
        for c in needs:
            w = max(c["spent"], 1000.0) / needs_weight_sum
            sug = round((needs_pool * w) / 100.0) * 100.0
            proposed.append(
                {
                    "category_id": c["category_id"],
                    "category_name": c["category_name"],
                    "current_limit": c["monthly_limit"] or None,
                    "suggested_limit": float(max(sug, 500.0)),
                    "reason": "50% Needs allocation",
                }
            )

        wants_weight_sum = sum(max(c["spent"], 800.0) for c in wants) or 1.0
        for c in wants:
            w = max(c["spent"], 800.0) / wants_weight_sum
            sug = round((wants_pool * w) / 100.0) * 100.0
            proposed.append(
                {
                    "category_id": c["category_id"],
                    "category_name": c["category_name"],
                    "current_limit": c["monthly_limit"] or None,
                    "suggested_limit": float(max(sug, 500.0)),
                    "reason": "30% Wants allocation",
                }
            )

        basis_note = (
            f"your recorded income of ₹{income:,.2f}"
            if income > 0
            else f"an estimated baseline of ₹{base_income:,.2f}"
        )
        reply = (
            f"**50/30/20 Allocation Scenario ({ctx['month']})**\n\n"
            f"Based on {basis_note}:\n"
            f"- **50% Needs:** ₹{needs_pool:,.2f} across {len(needs)} essential categories\n"
            f"- **30% Wants:** ₹{wants_pool:,.2f} across {len(wants)} discretionary categories\n"
            f"- **20% Savings Target:** ₹{savings_pool:,.2f}\n\n"
            f"Review the proposed category limits below and click **Apply Plan to Budgets** to save them."
        )
        return {
            "reply": reply,
            "engine_used": "local_planner",
            "needs_ai_setup": False,
            "proposed_budgets": proposed,
            "follow_up_prompts": [
                "How can I save ₹5,000 this month?",
                "Check my budget pace",
                "Review recurring bills",
            ],
            "disclaimer": CHAT_DISCLAIMER,
        }

    # 2. Explicit Savings Target Planner (only when explicit target amount >= 100 or currency expression is present, OR exact cut command)
    extracted_target = _extract_target_amount(message)
    is_explicit_cut_cmd = any(
        k in msg_low for k in ("how can i save", "cut ", "reduce ", "trim ")
    )
    if extracted_target is not None or is_explicit_cut_cmd:
        target = extracted_target or 5000.0
        discretionary = sorted(
            [c for c in wants if (c["monthly_limit"] > 0 or c["spent"] > 0)],
            key=lambda x: max(x["monthly_limit"], x["spent"]),
            reverse=True,
        )
        if not discretionary:
            discretionary = wants[:3]

        total_base = sum(max(c["monthly_limit"], c["spent"], 1000.0) for c in discretionary) or 1.0
        proposed = []
        actual_saved = 0.0
        for c in discretionary:
            base_lim = c["monthly_limit"] if c["monthly_limit"] > 0 else max(c["spent"] * 1.1, 1000.0)
            share = max(c["monthly_limit"], c["spent"], 1000.0) / total_base
            cut = min(round((target * share) / 50.0) * 50.0, base_lim * 0.5)
            new_lim = round(max(base_lim - cut, 500.0), 2)
            diff = round(base_lim - new_lim, 2)
            actual_saved += diff
            proposed.append(
                {
                    "category_id": c["category_id"],
                    "category_name": c["category_name"],
                    "current_limit": c["monthly_limit"] or round(base_lim, 2),
                    "suggested_limit": float(new_lim),
                    "reason": f"Trimmed by ₹{diff:,.0f} toward ₹{target:,.0f} goal",
                }
            )

        reply = (
            f"**Savings Target Scenario: ₹{target:,.2f}/month**\n\n"
            f"Proportionally trimming your top discretionary (`wants`) categories reduces planned spend by "
            f"**₹{actual_saved:,.2f}/month** (₹{actual_saved * 12:,.2f}/year) without touching essential needs."
        )
        return {
            "reply": reply,
            "engine_used": "local_planner",
            "needs_ai_setup": False,
            "proposed_budgets": proposed,
            "follow_up_prompts": [
                "Build a 50/30/20 budget",
                "Check my budget pace",
                "Review recurring bills",
            ],
            "disclaimer": CHAT_DISCLAIMER,
        }

    # 3. Overspend & Pace Check
    if any(k in msg_low for k in ("pace", "overspend", "alert", "status")):
        ahead = [
            c
            for c in cats
            if c["monthly_limit"] > 0 and c["utilization_pct"] > max(elapsed + 5.0, 10.0)
        ]
        over = [c for c in cats if c["status"] == "over_budget"]
        lines = [
            f"**Budget Pace Check ({ctx['month']})**",
            f"- **Month Elapsed:** {elapsed:.0f}% · **Days Remaining:** {ctx['days_remaining']}",
            f"- **Spent vs. Budget:** ₹{spent:,.2f} / ₹{budget:,.2f} · **Safe to Spend Today:** ₹{ctx['safe_to_spend_today']:,.2f}",
        ]
        if over:
            lines.append(
                "- **Over / Near Limit:** "
                + ", ".join(f"{c['category_name']} ({c['utilization_pct']:.0f}%)" for c in over)
            )
        elif ahead:
            lines.append(
                "- **Pacing Ahead of Calendar:** "
                + ", ".join(f"{c['category_name']} ({c['utilization_pct']:.0f}%)" for c in ahead[:4])
            )
        else:
            lines.append("- All budgeted categories are currently pacing within your monthly timeline.")

        return {
            "reply": "\n".join(lines),
            "engine_used": "local_planner",
            "needs_ai_setup": False,
            "proposed_budgets": [],
            "follow_up_prompts": [
                "How can I save ₹5,000 this month?",
                "Build a 50/30/20 budget",
            ],
            "disclaimer": CHAT_DISCLAIMER,
        }

    # 4. Recurring Bills Audit
    if any(k in msg_low for k in ("recurring", "subscription", "bills", "fixed")):
        rec_items = ctx["recurring_commitments"]
        rec_total = ctx["monthly_commitment_total"]
        pct_inc = (rec_total / income * 100) if income > 0 else 0.0
        if not rec_items:
            reply = (
                f"**Recurring Bills Audit ({ctx['month']})**\n\n"
                "No recurring monthly commitments (~25–35 day cadence) detected yet in your local ledger."
            )
        else:
            item_lines = "\n".join(
                f"- **{r['merchant']}**: ₹{r['avg_amount']:,.2f} (~every {r['cadence_days']}d)"
                for r in rec_items[:6]
            )
            inc_note = f" ({pct_inc:.1f}% of your ₹{income:,.2f} monthly income)" if income > 0 else ""
            reply = (
                f"**Recurring Commitments: ₹{rec_total:,.2f}/mo**{inc_note}\n\n"
                f"{item_lines}"
            )
        return {
            "reply": reply,
            "engine_used": "local_planner",
            "needs_ai_setup": False,
            "proposed_budgets": [],
            "follow_up_prompts": [
                "Build a 50/30/20 budget",
                "How can I save ₹5,000 this month?",
            ],
            "disclaimer": CHAT_DISCLAIMER,
        }

    # 5. Open-ended / Conversational Fallback when no live LLM is connected
    net = ctx["net_balance"]
    wants_total = sum(w["spent"] for w in wants)
    top_wants = ctx["top_wants"]
    levers = (
        ", ".join(f"{w['category_name']} (₹{w['spent']:,.2f})" for w in top_wants[:2])
        if top_wants
        else "no discretionary spend recorded yet"
    )
    reply = (
        f"**Offline Ledger Snapshot ({ctx['month']})**\n\n"
        f"- **Current Monthly Surplus (Net):** ₹{net:,.2f} (3-mo avg: ₹{ctx['avg_3m_surplus']:,.2f}/mo)\n"
        f"- **Discretionary (`wants`) Headroom:** ₹{wants_total:,.2f} across {levers}\n"
        f"- **Safe to Spend Today:** ₹{ctx['safe_to_spend_today']:,.2f}\n\n"
        f"For open-ended purchase goals or conversational advice (e.g. timelines without affecting your lifestyle), "
        f"connect a free **Gemini**, **Groq**, or **Local Ollama** provider using **Connect AI** above."
    )
    return {
        "reply": reply,
        "engine_used": "local_planner",
        "needs_ai_setup": True,
        "proposed_budgets": [],
        "follow_up_prompts": [
            "Build a 50/30/20 budget",
            "How can I save ₹5,000 this month?",
            "Check my budget pace",
        ],
        "disclaimer": CHAT_DISCLAIMER,
    }


def _check_ollama_available() -> Optional[str]:
    base_url = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
    try:
        with httpx.Client(timeout=1.5) as client:
            r = client.get(f"{base_url}/api/tags")
            if r.status_code == 200:
                models = r.json().get("models") or []
                env_model = os.getenv("OLLAMA_MODEL")
                if env_model:
                    return env_model
                if models:
                    return str(models[0].get("name", "llama3.2"))
                return "llama3.2"
    except Exception:
        return None
    return None


def _detect_key_provider(api_key: str) -> str:
    if api_key.startswith("gsk_"):
        return "groq"
    if api_key.startswith("sk-or-"):
        return "openrouter"
    if api_key.startswith("sk-"):
        return "openai"
    return "gemini"


def get_chat_status(provider: str = "auto", api_key: Optional[str] = None) -> dict:
    """Inspect configured env vars / BYOK key / local Ollama availability."""
    available: list[str] = []
    if os.getenv("GEMINI_API_KEY"):
        available.append("gemini")
    if os.getenv("GROQ_API_KEY"):
        available.append("groq")
    if os.getenv("OPENAI_API_KEY"):
        available.append("openai")
    if os.getenv("OPENROUTER_API_KEY"):
        available.append("openrouter")
    if _check_ollama_available() is not None:
        available.append("ollama")

    engine, _ = _resolve_provider(provider, api_key)
    if engine != "local" and engine not in available:
        available.insert(0, engine)

    return {
        "active_provider": engine if engine != "local" else "local_planner",
        "ai_connected": engine != "local",
        "available_providers": available,
    }


def _resolve_provider(provider: str, api_key: Optional[str]) -> tuple[str, Optional[str]]:
    if provider == "local":
        return "local", None
    if provider == "gemini":
        key = api_key or os.getenv("GEMINI_API_KEY")
        return ("gemini", key) if key else ("local", None)
    if provider == "groq":
        key = api_key or os.getenv("GROQ_API_KEY")
        return ("groq", key) if key else ("local", None)
    if provider == "openai":
        key = api_key or os.getenv("OPENAI_API_KEY")
        return ("openai", key) if key else ("local", None)
    if provider == "openrouter":
        key = api_key or os.getenv("OPENROUTER_API_KEY")
        return ("openrouter", key) if key else ("local", None)
    if provider == "ollama":
        return "ollama", None

    # auto order: user-supplied key -> GEMINI -> GROQ -> OPENAI -> OPENROUTER -> Ollama -> local
    if api_key:
        return _detect_key_provider(api_key), api_key
    if os.getenv("GEMINI_API_KEY"):
        return "gemini", os.getenv("GEMINI_API_KEY")
    if os.getenv("GROQ_API_KEY"):
        return "groq", os.getenv("GROQ_API_KEY")
    if os.getenv("OPENAI_API_KEY"):
        return "openai", os.getenv("OPENAI_API_KEY")
    if os.getenv("OPENROUTER_API_KEY"):
        return "openrouter", os.getenv("OPENROUTER_API_KEY")
    if _check_ollama_available() is not None:
        return "ollama", None
    return "local", None


def _parse_llm_json(raw_text: str) -> dict:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    data = json.loads(cleaned)
    if not isinstance(data, dict) or "reply" not in data:
        raise ValueError("Invalid LLM JSON payload")
    return data


def _call_external_llm(
    engine: str,
    api_key: Optional[str],
    model: Optional[str],
    message: str,
    history: list[dict],
    ctx: dict,
) -> dict:
    system_prompt = (
        "You are ClearLedger's conversational Budget Planner ANI.\n"
        "STRICT RULES:\n"
        "1. Answer ANY open-ended personal budgeting, purchase-goal, savings-timeline, or spending-habit question naturally using ONLY exact ₹ numbers from the JSON financial snapshot below. Never invent transactions or totals.\n"
        "2. For purchase goals (e.g. PS5, laptop, trip), estimate realistic cost (stating the assumption clearly), calculate a painless monthly savings plan using the user's real monthly surplus (net_balance / avg_3m_surplus) + gentle optional trims from 'wants' without cutting essential 'needs'.\n"
        "3. Return proposed_budgets ONLY when budget limit changes actually make sense (return [] if current surplus already covers the goal cleanly).\n"
        "4. Frame all responses neutrally as informational budgeting scenarios, never regulated financial advice.\n"
        "5. Return ONLY valid JSON matching:\n"
        '{"reply": "markdown string with ₹ figures", "proposed_budgets": [{"category_id": int, "category_name": str, "current_limit": number|null, "suggested_limit": number, "reason": str}], "follow_up_prompts": [str]}\n\n'
        f"FINANCIAL SNAPSHOT:\n{json.dumps(ctx)}"
    )

    trimmed_history = history[-12:]

    with httpx.Client(timeout=15.0) as client:
        if engine == "gemini":
            model_name = model or "gemini-2.5-flash"
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
            contents = []
            for h in trimmed_history:
                role = "model" if h["role"] == "assistant" else "user"
                contents.append({"role": role, "parts": [{"text": h["content"]}]})
            contents.append({"role": "user", "parts": [{"text": message}]})

            resp = client.post(
                url,
                params={"key": api_key},
                json={
                    "systemInstruction": {"parts": [{"text": system_prompt}]},
                    "contents": contents,
                    "generationConfig": {"responseMimeType": "application/json", "temperature": 0.25},
                },
            )
            resp.raise_for_status()
            text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
            return _parse_llm_json(text)

        if engine in {"groq", "openai", "openrouter"}:
            endpoint_map = {
                "groq": ("https://api.groq.com/openai/v1/chat/completions", "llama-3.3-70b-versatile"),
                "openai": ("https://api.openai.com/v1/chat/completions", "gpt-4o-mini"),
                "openrouter": ("https://openrouter.ai/api/v1/chat/completions", "openai/gpt-4o-mini"),
            }
            url, default_model = endpoint_map[engine]
            model_name = model or default_model
            messages = [{"role": "system", "content": system_prompt}]
            for h in trimmed_history:
                messages.append({"role": h["role"], "content": h["content"]})
            messages.append({"role": "user", "content": message})

            resp = client.post(
                url,
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "model": model_name,
                    "messages": messages,
                    "response_format": {"type": "json_object"},
                    "temperature": 0.25,
                },
            )
            resp.raise_for_status()
            text = resp.json()["choices"][0]["message"]["content"]
            return _parse_llm_json(text)

        # ollama
        base_url = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
        detected_model = _check_ollama_available() or "llama3.2"
        model_name = model or detected_model
        messages = [{"role": "system", "content": system_prompt}]
        for h in trimmed_history:
            messages.append({"role": h["role"], "content": h["content"]})
        messages.append({"role": "user", "content": message})

        resp = client.post(
            f"{base_url}/api/chat",
            json={"model": model_name, "messages": messages, "stream": False, "format": "json"},
        )
        resp.raise_for_status()
        text = resp.json()["message"]["content"]
        return _parse_llm_json(text)


def generate_budget_reply(
    db: Session,
    user_id: int,
    message: str,
    month: str,
    history: list[dict],
    provider: str = "auto",
    api_key: Optional[str] = None,
    model: Optional[str] = None,
) -> dict:
    """Generate a grounded budget planning reply using Live LLM or Local Smart Planner."""
    ctx = build_budget_context(db, user_id, month)
    engine, resolved_key = _resolve_provider(provider, api_key)

    if engine in {"gemini", "groq", "openai", "openrouter", "ollama"}:
        try:
            parsed = _call_external_llm(
                engine=engine,
                api_key=resolved_key,
                model=model,
                message=message,
                history=history,
                ctx=ctx,
            )
            valid_cat_ids = {c["category_id"] for c in ctx["categories"]}
            clean_proposals = []
            for p in parsed.get("proposed_budgets", []) or []:
                cid = p.get("category_id")
                if isinstance(cid, int) and cid in valid_cat_ids:
                    clean_proposals.append(
                        {
                            "category_id": cid,
                            "category_name": str(p.get("category_name", "")),
                            "current_limit": p.get("current_limit"),
                            "suggested_limit": float(max(float(p.get("suggested_limit", 0)), 0)),
                            "reason": str(p.get("reason", "AI-suggested allocation")),
                        }
                    )
            return {
                "reply": str(parsed["reply"]),
                "engine_used": engine,
                "needs_ai_setup": False,
                "proposed_budgets": clean_proposals,
                "follow_up_prompts": [
                    str(s) for s in (parsed.get("follow_up_prompts") or [])[:3]
                ],
                "disclaimer": CHAT_DISCLAIMER,
            }
        except Exception:
            fallback = _local_smart_planner(message, ctx)
            fallback["reply"] = (
                f"*(External provider `{engine}` unavailable — answered via Local Smart Planner)*\n\n"
                + fallback["reply"]
            )
            return fallback

    return _local_smart_planner(message, ctx)
