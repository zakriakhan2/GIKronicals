import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/db";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@/lib/constants";
import { formatPKR, formatEventFull } from "@/lib/utils";
import {
  MAX_AMOUNT, categoryForPlace, categoryFromText, createExpense, estimateOutingCost, getBudgetStatus,
  getSpendingSummary, listRecentExpenses, matchPlace, type SpendPeriod,
} from "@/lib/services/expense-service";
import { getLlm, type Llm } from "./llm";
import { createSkillKit, getSkill, type SkillKit } from "@/lib/skills/loader";
import { formatCoach } from "@/lib/skills/local";
import type { AgentResult, ChatTurn, LoggedExpense } from "./types";

const MAX_STEPS = 6;
const PERIODS: SpendPeriod[] = ["today", "week", "month", "last_30_days"];

export type ExpenseAgentInput = { userId: string; message: string; history?: ChatTurn[]; role?: string; skill?: string };

/**
 * Expense Tracking sub-agent. A language model (Gemini or Claude) with tool-calling when a key is set,
 * otherwise (or on any API failure) a rule-based local parser and summariser.
 */
export async function askExpenseAgent(input: ExpenseAgentInput): Promise<AgentResult> {
  const llm = getLlm();
  const kit = createSkillKit("expense-tracking", input.role ?? "STUDENT", input.skill);
  let result: AgentResult | null = null;
  if (llm) {
    try {
      result = await runClaude(llm, input, kit);
    } catch (err) {
      console.error("[expense-agent] AI model call failed, using local mode:", err);
    }
  }
  result ??= await runLocal(input, kit);
  return { ...result, skillsUsed: [...kit.used] };
}

const toLogged = (e: { id: string; amount: number; category: string; note: string; placeName: string | null }): LoggedExpense =>
  ({ id: e.id, amount: e.amount, category: e.category, note: e.note, placeName: e.placeName });

async function budgetLine(userId: string): Promise<string> {
  const b = await getBudgetStatus(userId);
  if (b.status === "no_budget") return "";
  const base = `This month: ${formatPKR(b.spentThisMonth)} of your ${formatPKR(b.monthlyBudget)} budget (${b.percentUsed}%).`;
  if (b.status === "over") return `${base} You are ${formatPKR(-b.remaining)} over budget.`;
  return `${base} About ${formatPKR(b.dailyAllowance ?? 0)} a day left for ${b.daysLeft} days.`;
}

// ------------------------------------------------------------------ AI model mode

const TOOLS: Anthropic.Tool[] = [
  {
    name: "log_expense",
    description: "Record one expense for the student. Only call when the student clearly states an amount and what it was spent on.",
    input_schema: {
      type: "object",
      properties: {
        amount: { type: "integer", description: "Amount in PKR" },
        category: { type: "string", enum: [...EXPENSE_CATEGORIES] },
        note: { type: "string", description: "Short description, e.g. 'coffee and fries'" },
        place: { type: "string", description: "Place name if mentioned" },
        days_ago: { type: "integer", description: "0 for today, 1 for yesterday" },
      },
      required: ["amount", "category"],
    },
  },
  {
    name: "get_spending_summary",
    description: "Totals, category breakdown, daily average, comparison with the previous period and the biggest expense.",
    input_schema: {
      type: "object",
      properties: { period: { type: "string", enum: PERIODS }, category: { type: "string", enum: [...EXPENSE_CATEGORIES] } },
    },
  },
  {
    name: "list_recent_expenses",
    description: "The student's most recent expense entries.",
    input_schema: { type: "object", properties: { limit: { type: "integer" } } },
  },
  {
    name: "estimate_outing_cost",
    description: "Estimated cost per person and in total for a place (e.g. Tarbela Dam, Campus Cafe) or a category (trip, cafe, restaurant).",
    input_schema: {
      type: "object",
      properties: { place_or_category: { type: "string" }, people: { type: "integer" } },
      required: ["place_or_category"],
    },
  },
  { name: "get_budget_status", description: "Monthly budget, amount spent, remaining and a daily allowance.", input_schema: { type: "object", properties: {} } },
];

async function runClaude(llm: Llm, { userId, message, history = [] }: ExpenseAgentInput, kit: SkillKit): Promise<AgentResult> {
  const client = llm.client;
  const logged: LoggedExpense[] = [];
  const toolsUsed: string[] = [];

  const execute = async (name: string, raw: unknown): Promise<unknown> => {
    const a = (raw ?? {}) as Record<string, unknown>;
    try {
      if (name === "log_expense") {
        const place = typeof a.place === "string" ? await prisma.place.findMany().then((p) => matchPlace(a.place as string, p)) : null;
        const daysAgo = Math.min(Math.max(Number(a.days_ago) || 0, 0), 60);
        const e = await createExpense(userId, {
          amount: Number(a.amount), category: String(a.category), note: typeof a.note === "string" ? a.note : "",
          placeName: place?.name ?? (typeof a.place === "string" ? a.place : null), spentAt: new Date(Date.now() - daysAgo * 86400000),
        });
        logged.push(toLogged(e));
        return { ok: true, id: e.id, amount: e.amount, category: EXPENSE_CATEGORY_LABELS[e.category as ExpenseCategory], budget: await getBudgetStatus(userId) };
      }
      if (name === "get_spending_summary") {
        const period = PERIODS.includes(a.period as SpendPeriod) ? (a.period as SpendPeriod) : "month";
        return await getSpendingSummary(userId, period, typeof a.category === "string" ? a.category : undefined);
      }
      if (name === "list_recent_expenses") return await listRecentExpenses(userId, Number(a.limit) || 10);
      if (name === "estimate_outing_cost") {
        return (await estimateOutingCost(String(a.place_or_category ?? ""), { people: Number(a.people) || 1, userId })) ?? { error: "No matching place or category." };
      }
      if (name === "get_budget_status") return await getBudgetStatus(userId);
      return { error: `Unknown tool ${name}` };
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Tool failed" };
    }
  };

  const system = [
    "You are the Expense Tracking Agent inside Gikronicles, helping a GIKI student (Topi, Pakistan) track daily spending in PKR.",
    "Categories: Mess, Campus Cafe, Campus Restaurants, Trips & Outings. Use the tools; never invent amounts or totals.",
    "Log an expense only when the student clearly gives an amount and what it was for. If the category is unclear, ask one short question instead of guessing.",
    "After logging, confirm in one sentence and mention the budget status if a budget is set. Keep answers under about 100 words, plain text, short '-' lists.",
    `Today is ${formatEventFull(new Date())} (Pakistan time).`,
    kit.prompt,
  ].filter(Boolean).join("\n");

  const messages: Anthropic.MessageParam[] = [...history.map((h) => ({ role: h.role, content: h.content })), { role: "user", content: message }];

  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await client.messages.create({ model: llm.model, max_tokens: 1024, system, tools: [...TOOLS, ...kit.tools], messages });
    if (res.stop_reason !== "tool_use") {
      const reply = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
      return { reply: reply || "Done.", mode: "ai", toolsUsed, sources: [], logged };
    }
    messages.push({ role: "assistant", content: res.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of res.content) {
      if (block.type !== "tool_use") continue;
      toolsUsed.push(block.name);
      results.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(kit.owns(block.name) ? kit.run(block.input) : await execute(block.name, block.input)) });
    }
    messages.push({ role: "user", content: results });
  }
  return { reply: "That took more steps than I can do in one go. Try one request at a time.", mode: "ai", toolsUsed, sources: [], logged };
}

// ------------------------------------------------------------------ Local mode

function extractAmount(segment: string): number | null {
  const cleaned = segment
    .replace(/\b\d+\s*(?:days?|people|persons?|friends|guys)\b(?:\s*ago)?/gi, " ")
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, " ");
  for (const m of cleaned.matchAll(/(\d[\d,]*(?:\.\d+)?)(\s?k\b)?/gi)) {
    const value = Math.round(parseFloat(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1));
    if (value >= 10 && value <= MAX_AMOUNT) return value;
  }
  return null;
}

function daysAgoFrom(text: string): number {
  if (/\byesterday\b/i.test(text)) return 1;
  const m = text.match(/(\d+)\s*days?\s*ago/i);
  return m ? Math.min(parseInt(m[1], 10), 60) : 0;
}

function detectPeriod(q: string): SpendPeriod {
  if (/\btoday\b/.test(q)) return "today";
  if (/this week|last 7|past week|last week/.test(q)) return "week";
  if (/last 30|past month|30 days/.test(q)) return "last_30_days";
  return "month";
}

async function runLocal({ userId, message, skill }: ExpenseAgentInput, kit: SkillKit): Promise<AgentResult> {
  const q = message.toLowerCase();
  const toolsUsed: string[] = [];
  const done = (reply: string, logged?: LoggedExpense[]): AgentResult => ({ reply, mode: "local", toolsUsed, sources: [], logged });

  // Skill: budget-coach ("/coach", or asking for advice about spending, saving or budgeting).
  if (skill === "budget-coach" || /\b(coach|advice|advise|tips?|save|saving|overspend\w*|cut back|how am i doing)\b/.test(q) && !/\d{3,}/.test(q)) {
    kit.markUsed("budget-coach");
    toolsUsed.push("get_spending_summary", "get_budget_status");
    const [sum, budget] = await Promise.all([getSpendingSummary(userId, "last_30_days"), getBudgetStatus(userId)]);
    const reference = getSkill("budget-coach")?.references.map((r) => r.text).join("\n\n") ?? "";
    return done(formatCoach({ total: sum.total, byCategory: sum.byCategory, budget }, reference));
  }
  const places = await prisma.place.findMany();

  const isQuestion = /^\s*(how|what|which|when|can|could|should|is|are|will|do|does)\b/.test(q) || q.includes("?");
  const wantsEstimate = /\b(estimate|cost|price|expensive|afford|would .* cost)\b/.test(q);
  const amountPresent = extractAmount(message) !== null;

  // 1. Logging: "Log 350 PKR at Campus Cafe", "Spent 700 at campus restaurants yesterday and 150 at mess"
  if (amountPresent && !wantsEstimate && !(isQuestion && !/\b(log|add|record)\b/.test(q))) {
    const segments = message.split(/\s+(?:and|&)\s+|;\s*|\n|,\s+/).map((s) => s.trim()).filter(Boolean);
    const logged: LoggedExpense[] = [];
    const unclear: string[] = [];
    const defaultDays = daysAgoFrom(message);
    toolsUsed.push("log_expense");
    for (const seg of segments) {
      const amount = extractAmount(seg);
      if (!amount) continue;
      const place = matchPlace(seg, places);
      const category = place ? categoryForPlace(place) : categoryFromText(seg);
      if (!category) { unclear.push(`${formatPKR(amount)}`); continue; }
      const note = seg.replace(/^(?:please\s+)?(?:i\s+)?(?:log|add|record|spent|spend|paid|had)\s+/i, "").slice(0, 80);
      const e = await createExpense(userId, {
        amount, category, note: note.charAt(0).toUpperCase() + note.slice(1), placeName: place?.name ?? null,
        spentAt: new Date(Date.now() - (daysAgoFrom(seg) || defaultDays) * 86400000),
      });
      logged.push(toLogged(e));
    }
    const lines = logged.map((e) => `- ${formatPKR(e.amount)} under ${EXPENSE_CATEGORY_LABELS[e.category as ExpenseCategory]}`);
    const parts: string[] = [];
    if (logged.length) parts.push(`Logged:\n${lines.join("\n")}`);
    if (unclear.length) {
      parts.push(`I couldn't tell which category ${unclear.join(" and ")} belongs to. Say Mess, Campus Cafe, Campus Restaurants, or Trips, for example "${unclear[0]} at Campus Cafe".`);
    }
    if (logged.length) {
      const b = await budgetLine(userId);
      if (b) parts.push(b);
    }
    return done(parts.join("\n\n"), logged);
  }

  // 2. Cost estimates: "What would a Tarbela trip cost for 4 people?"
  if (wantsEstimate) {
    toolsUsed.push("estimate_outing_cost");
    const people = Number(q.match(/(\d+)\s*(?:people|persons?|friends|of us)/)?.[1] ?? q.match(/\bfor\s+(\d+)\b/)?.[1]) || 1;
    const est = await estimateOutingCost(message, { people, userId });
    if (!est) return done(`I couldn't match that to a place or category. Try a place like "Tarbela Dam" or a category like "campus cafe" or "trip".`);
    const lines = [`${est.basis}: about ${formatPKR(est.perPerson.avg)} per person (usually ${formatPKR(est.perPerson.min)} to ${formatPKR(est.perPerson.max)}).`];
    if (est.people > 1) lines.push(`For ${est.people} people: about ${formatPKR(est.total.avg)}.`);
    if (est.personalAverage) lines.push(`Your own average for ${EXPENSE_CATEGORY_LABELS[est.matched.category]} is ${formatPKR(est.personalAverage)} per entry.`);
    const b = await budgetLine(userId);
    if (b) lines.push(b);
    return done(lines.join("\n"));
  }

  // 3. Budget questions
  if (/\b(budget|left|remaining|afford)\b/.test(q) && !/\bspent|spend/.test(q)) {
    toolsUsed.push("get_budget_status");
    const b = await budgetLine(userId);
    return done(b || "You haven't set a monthly budget yet. You can set one on the Expenses page.");
  }

  // 4. Summaries and patterns
  toolsUsed.push("get_spending_summary");
  const period = detectPeriod(q);
  const category = EXPENSE_CATEGORIES.find((c) => categoryFromText(q) === c);
  const s = await getSpendingSummary(userId, period, category);
  if (s.count === 0) return done(`Nothing logged ${s.label.toLowerCase()}${category ? ` under ${EXPENSE_CATEGORY_LABELS[category]}` : ""}. Try "Log 350 PKR at Campus Cafe".`);

  const lines = [`${s.label}: ${formatPKR(s.total)} across ${s.count} entries (about ${formatPKR(s.dailyAverage)} a day).`];
  if (!category) {
    for (const c of EXPENSE_CATEGORIES) if (s.byCategory[c] > 0) lines.push(`- ${EXPENSE_CATEGORY_LABELS[c]}: ${formatPKR(s.byCategory[c])}`);
    if (s.topCategory) lines.push(`Biggest share: ${EXPENSE_CATEGORY_LABELS[s.topCategory]} (${Math.round((s.byCategory[s.topCategory] / s.total) * 100)}%).`);
  }
  if (s.changePct !== null) lines.push(`Compared with the period before it (${formatPKR(s.previousTotal)}), that is ${s.changePct >= 0 ? "up" : "down"} ${Math.abs(s.changePct)}%.`);
  if (s.biggest) lines.push(`Largest single expense: ${formatPKR(s.biggest.amount)} (${EXPENSE_CATEGORY_LABELS[s.biggest.category as ExpenseCategory] ?? s.biggest.category}).`);
  const b = await budgetLine(userId);
  if (b) lines.push(b);
  return done(lines.join("\n"));
}
