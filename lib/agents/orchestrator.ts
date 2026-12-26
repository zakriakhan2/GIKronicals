import Anthropic from "@anthropic-ai/sdk";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS, type ExpenseCategory, type Role } from "@/lib/constants";
import { formatEventFull, formatPKR } from "@/lib/utils";
import { categoryFromText, getSpendingSummary, matchPlace } from "@/lib/services/expense-service";
import { prisma } from "@/lib/db";
import { askEventsAgent, resolveEventInText, resolveSocietyInText } from "./events-agent";
import { askExpenseAgent } from "./expense-agent";
import { askTripAgent } from "./trip-agent";
import { askKnowledgeAgent } from "./knowledge-agent";
import { getSkill, listSkills, ownerOf } from "@/lib/skills/loader";
import { getLlm, type Llm } from "./llm";
import type {
  AgentId, AgentResult, AgentSource, ChatTurn, Citation, Delegation, Handoff, LoggedExpense, McpCall, OrchestratorResult, Recommendation, StreamEvent,
} from "./types";

const MAX_STEPS = 8;

export type OrchestratorInput = {
  user: { id: string; role: Role; societyShortName?: string };
  message: string; history?: ChatTurn[];
  /** Set when the student typed a slash command such as /digest: the owning agent loads that skill first. */
  skill?: string;
};
type Emit = (event: StreamEvent) => void;

const firstLine = (text: string) => text.split("\n").find((l) => l.trim())?.trim().slice(0, 140) ?? "";
const STUDENT_ONLY = "Expense tracking and the trip planner are available on student accounts. I can still help with events and societies.";

/**
 * Main Coordinating Agent. Classifies intent, delegates to the Societies & Events, Expense Tracking
 * and Trip & Dine sub-agents (in sequence, passing facts between them), and combines their answers.
 * Uses a language model (Gemini or Claude) to route and synthesise when a key is set; otherwise a rule-based router.
 */
export async function askOrchestrator(input: OrchestratorInput, emit: Emit = () => {}): Promise<OrchestratorResult> {
  const run = createRun(input.user, emit);

  // A slash command names a skill. Send the request straight to the agent that owns it.
  const forced = input.skill ? getSkill(input.skill) : null;
  const owner = forced ? ownerOf(forced.name) : null;
  if (forced && owner && (forced.roles.length === 0 || forced.roles.includes(input.user.role))) {
    emit({ type: "route", agents: [owner] });
    const res = await run.delegate(owner, input.message, { skill: forced.name });
    return run.finish(res.mode, res.reply);
  }

  const llm = getLlm();
  if (llm) {
    try {
      return await runClaude(llm, input, run);
    } catch (err) {
      console.error("[orchestrator] AI model call failed:", err);
      // A sub-agent may already have acted (for example logged an expense), so never replay it.
      if (run.results.length > 0) {
        return run.finish("local", run.results.map((r) => r.reply).join("\n\n"));
      }
    }
  }
  return runLocal(input, run);
}

// ----------------------------------------------------------------------- run state

function createRun(user: OrchestratorInput["user"], emit: Emit) {
  const delegations: Delegation[] = [];
  const results: { agent: AgentId; reply: string }[] = [];
  const merged = {
    recommendations: new Map<string, Recommendation>(),
    handoffs: [] as Handoff[],
    sources: new Map<string, AgentSource>(),
    logged: [] as LoggedExpense[],
    toolsUsed: [] as string[],
    skills: new Set<string>(),
    mcp: [] as McpCall[],
    citations: [] as Citation[],
  };

  async function delegate(agent: AgentId, request: string, extra: { avoidCategories?: string[]; skill?: string } = {}): Promise<AgentResult> {
    if (agent !== "societies-events" && agent !== "campus-knowledge" && user.role !== "STUDENT") {
      return { reply: STUDENT_ONLY, mode: "local", toolsUsed: [], sources: [] };
    }
    const d: Delegation = { id: String(delegations.length + 1), agent, request: request.slice(0, 200), status: "running" };
    delegations.push(d);
    emit({ type: "delegation", delegation: { ...d } });
    try {
      let res =
        agent === "societies-events" ? await askEventsAgent({ message: request, role: user.role, societyShortName: user.societyShortName, skill: extra.skill })
        : agent === "campus-knowledge" ? await askKnowledgeAgent({ message: request, role: user.role, skill: extra.skill })
        : agent === "expense-tracking" ? await askExpenseAgent({ userId: user.id, message: request, role: user.role, skill: extra.skill })
        : await askTripAgent({ userId: user.id, message: request, avoidCategories: extra.avoidCategories, role: user.role, skill: extra.skill });
      // Each knowledge answer numbers its sources from [1]. Shift them so markers stay unique across one reply.
      let cites = res.citations ?? [];
      if (cites.length) {
        const offset = merged.citations.length;
        if (offset > 0) {
          cites = cites.map((c) => ({ ...c, n: c.n + offset }));
          res = { ...res, reply: res.reply.replace(/\[(\d+)\]/g, (_m, n) => `[${Number(n) + offset}]`), citations: cites };
        }
        merged.citations.push(...cites);
      }
      d.status = "done";
      d.summary = firstLine(res.reply);
      res.recommendations?.forEach((r) => merged.recommendations.set(r.placeId, r));
      res.sources.forEach((s) => merged.sources.set(`${s.type}:${s.id}`, s));
      merged.handoffs.push(...(res.handoffs ?? []));
      merged.logged.push(...(res.logged ?? []));
      res.skillsUsed?.forEach((k) => merged.skills.add(k));
      merged.mcp.push(...(res.mcpCalls ?? []));
      merged.toolsUsed.push(...res.toolsUsed.map((t) => `${agent}:${t}`));
      results.push({ agent, reply: res.reply });
      emit({ type: "delegation", delegation: { ...d } });
      return res;
    } catch (err) {
      console.error(`[orchestrator] ${agent} failed:`, err);
      d.status = "error";
      d.summary = "This agent hit a problem.";
      emit({ type: "delegation", delegation: { ...d } });
      return { reply: "That part hit a problem. Please try again.", mode: "local", toolsUsed: [], sources: [] };
    }
  }

  function finish(mode: "ai" | "local", reply: string): OrchestratorResult {
    return {
      reply, mode, delegations: delegations.map((d) => ({ ...d })), routing: [...new Set(delegations.map((d) => d.agent))],
      toolsUsed: merged.toolsUsed, sources: [...merged.sources.values()].slice(0, 6),
      recommendations: [...merged.recommendations.values()], handoffs: merged.handoffs, logged: merged.logged,
      skillsUsed: [...merged.skills], mcpCalls: merged.mcp, citations: merged.citations,
    };
  }

  return { delegate, finish, emit, results, delegations };
}
type Run = ReturnType<typeof createRun>;

// ------------------------------------------------------------------- AI model mode

async function runClaude(llm: Llm, { user, message, history = [] }: OrchestratorInput, run: Run): Promise<OrchestratorResult> {
  const client = llm.client;
  const isStudent = user.role === "STUDENT";

  const tools: Anthropic.Tool[] = [
    {
      name: "ask_knowledge_agent",
      description: "Delegate to the Campus Knowledge agent (RAG over the knowledge base). Use for how-to and explanatory questions answered from documents: how to use Gikronicles, guides and rules, descriptive questions about societies or places, uploaded documents. It replies with [n] citations.",
      input_schema: { type: "object", properties: { request: { type: "string", description: "A complete, self-contained question" } }, required: ["request"] },
    },
    {
      name: "ask_events_agent",
      description: "Delegate a lookup about campus events or societies (dates, venues, hosting society, past editions, what's on this week). It also writes weekly digests and, for society accounts, event announcements.",
      input_schema: { type: "object", properties: { request: { type: "string", description: "A complete, self-contained question" } }, required: ["request"] },
    },
  ];
  if (isStudent) {
    tools.push(
      {
        name: "ask_expense_agent",
        description: "Delegate to the Expense Tracking agent: log an expense, summarise spending, check budget, estimate costs, or coach the student on saving. Only ask it to LOG when the student clearly asked to log something.",
        input_schema: { type: "object", properties: { request: { type: "string" } }, required: ["request"] },
      },
      {
        name: "ask_trip_agent",
        description: "Delegate to the Trip & Dine Planner agent for meal or outing recommendations (including group outings). It checks costs and budget with the Expense agent itself. Include budget limits and distance in the request.",
        input_schema: {
          type: "object",
          properties: {
            request: { type: "string" },
            avoid_categories: { type: "array", items: { type: "string", enum: [...EXPENSE_CATEGORIES] }, description: "Expense categories to steer away from" },
          },
          required: ["request"],
        },
      },
    );
  }

  const system = [
    "You are the main coordinating agent of Gikronicles, a companion app for students at GIKI (Topi, Pakistan). You do not answer from your own knowledge: you route requests to specialist agents and combine their answers.",
    "Agents: Campus Knowledge (documents and how-to questions, with citations), Societies & Events (calendar, societies), " + (isStudent ? "Expense Tracking (spending, budget, logging), Trip & Dine Planner (meals and outings with budget checks)." : "and that is all this account can use besides Campus Knowledge; expense tracking and trip planning are for student accounts."),
    "Each agent has its own skills (reusable instructions such as weekly digest, budget coaching, outing planning) and loads them itself, so just delegate the whole request.",
    "When the Campus Knowledge agent answers, keep its [n] citation markers in your final answer exactly as given.",
    "Call only the agents needed. For multi-part requests call them one after another and pass useful facts forward (for example spending totals into the trip request, or an avoid_categories list when the student has been spending heavily in one category).",
    "Never ask the Expense agent to log anything unless the student clearly asked to log or record an expense.",
    "Write one short combined answer (under about 140 words, plain text, short '-' lists). The app already shows place cards and event links, so don't repeat every detail. If a request is outside what the agents do (payments, ordering food, booking rides), say so briefly.",
    `Today is ${formatEventFull(new Date())} (Pakistan time).`,
  ].join("\n");

  const messages: Anthropic.MessageParam[] = [...history.map((h) => ({ role: h.role, content: h.content })), { role: "user", content: message }];

  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await client.messages.create({ model: llm.model, max_tokens: 1024, system, tools, messages });
    if (res.stop_reason !== "tool_use") {
      const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
      return run.finish("ai", text || run.results.map((r) => r.reply).join("\n\n") || "I couldn't work out how to help with that.");
    }
    messages.push({ role: "assistant", content: res.content });
    const outputs: Anthropic.ToolResultBlockParam[] = [];
    for (const block of res.content) {
      if (block.type !== "tool_use") continue;
      const a = (block.input ?? {}) as { request?: string; avoid_categories?: string[] };
      const agent: AgentId | null = block.name === "ask_knowledge_agent" ? "campus-knowledge" : block.name === "ask_events_agent" ? "societies-events" : block.name === "ask_expense_agent" ? "expense-tracking" : block.name === "ask_trip_agent" ? "trip-dine" : null;
      if (!agent || !a.request) {
        outputs.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify({ error: "Unknown tool or empty request." }), is_error: true });
        continue;
      }
      const avoid = (a.avoid_categories ?? []).filter((c): c is ExpenseCategory => (EXPENSE_CATEGORIES as readonly string[]).includes(c));
      const sub = await run.delegate(agent, a.request.slice(0, 500), { avoidCategories: avoid });
      outputs.push({
        type: "tool_result", tool_use_id: block.id,
        content: JSON.stringify({
          reply: sub.reply,
          places: sub.recommendations?.map((r) => ({ name: r.name, perPerson: r.cost.perPersonAvg, verdict: r.feasibility.verdict })),
          logged: sub.logged?.map((l) => ({ amount: l.amount, category: l.category })),
        }),
      });
    }
    messages.push({ role: "user", content: outputs });
  }
  return run.finish("ai", run.results.map((r) => r.reply).join("\n\n") || "That request needed more steps than I can do at once. Try splitting it up.");
}

// -------------------------------------------------------------------- local mode

const SPLIT = new RegExp(
  "(?<=[.?!;])\\s+|,?\\s+(?:and then|and also|then|also|plus)\\s+|,\\s+and\\s+|\\s+and\\s+(?=(?:suggest|recommend|find|show|tell|log|add|record|what|how|where|which|who|can|could|should|plan|give|check)\\b)",
  "i",
);
export const splitClauses = (m: string) => m.split(SPLIT).map((c) => c.trim()).filter((c) => c.length > 2);

const EVENTS_RE = /\b(events?|societ(?:y|ies)|happening|workshops?|competitions?|calendar|hosting|hosted|hosts?|organi[sz]\w*|past editions?|hackathon|seminar|festival|schedule|tournament)\b/;
const TRIP_RE = /\b(dinner|lunch|breakfast|eat|meals?|restaurants?|food|hungry|snacks?|trip|outing|hike|picnic|visit|tarbela|ghazi|swabi|topi|spot|scenic|bbq|weekend|go out|sightseeing|cafe|chai)\b/;
const STRONG_SPEND_RE = /\b(spent|spend|spending|expenses?|logged|paid|log)\b/;
const PLAN_RE = /\b(suggest|recommend|where|plan|find|options?|ideas?|should we|can we|go to|afford|worth)\b/;
const DIGEST_RE = /\b(digest|round-?up|recap)\b/;
const COACH_RE = /\b(coach|advice|advise|saving tips|save money|how (?:can|do) i save|cut back|overspend\w*|how am i doing)\b/;
const ANNOUNCE_RE = /\b(announcement|caption|promo post|reminder post)\b/;
const HOWTO_RE = /^(how (do|can|does|should|to)|where (do|can) i|what (is|are) the (default|difference)|does (the )?(app|gikronicles)|is there a way)\b|\b(user guide|faq|knowledge base|handbook|polic(?:y|ies))\b/;
const CONTEXT_RE = /,?\s*\b(?:based on|given|considering|according to|depending on|looking at)\s+(.*)$/i;

type Step = { agent: AgentId; request: string; heading: string; context?: ExpenseCategory | "ALL"; avoid?: boolean };

async function planClause(clause: string): Promise<Step[]> {
  const base = clause.replace(/^(?:and|also|then|plus|please)\s+/i, "").replace(/[?.!]+$/, "").trim();
  const q = base.toLowerCase();
  const steps: Step[] = [];

  const isLogging = /\b(log|add|record|spent|paid)\b/.test(q) && /\d/.test(q.replace(/\d+\s*(?:days?|people|friends)/g, ""));
  if (isLogging && !/^(how|what|which)\b/.test(q)) {
    return [{ agent: "expense-tracking", request: base, heading: "Expense log" }];
  }

  if (COACH_RE.test(q)) return [{ agent: "expense-tracking", request: base, heading: "Budget coaching" }];
  if (DIGEST_RE.test(q)) return [{ agent: "societies-events", request: base, heading: "Campus digest" }];
  if (ANNOUNCE_RE.test(q)) return [{ agent: "societies-events", request: base, heading: "Announcement draft" }];
  if (HOWTO_RE.test(q)) return [{ agent: "campus-knowledge", request: base, heading: "From the knowledge base" }];

  const ctx = CONTEXT_RE.exec(base);
  const contextPhrase = ctx && /(spend|spent|spending|expenses?|budget|money)/i.test(ctx[1]) ? ctx[1] : null;
  const main = contextPhrase && ctx ? base.slice(0, ctx.index).trim() : base;
  const mq = main.toLowerCase();

  if (STRONG_SPEND_RE.test(mq) && !PLAN_RE.test(mq)) {
    return [{ agent: "expense-tracking", request: main, heading: "Your spending" }];
  }

  const places = await prisma.place.findMany({ select: { name: true } });
  const eventHit = (await resolveEventInText(mq)) || (await resolveSocietyInText(mq));
  const wantsEvents = EVENTS_RE.test(mq) || !!eventHit;
  const wantsTrip = TRIP_RE.test(mq) || !!matchPlace(mq, places);

  if (wantsEvents) steps.push({ agent: "societies-events", request: main, heading: "Campus events" });
  if (wantsTrip) {
    if (contextPhrase) {
      const cat = categoryFromText(contextPhrase);
      const label = cat ? EXPENSE_CATEGORY_LABELS[cat] : null;
      steps.push({
        agent: "expense-tracking", heading: "Your spending", context: cat ?? "ALL",
        request: `How much have I spent${label ? ` at ${label}` : ""} in the last 30 days?`,
      });
    }
    steps.push({ agent: "trip-dine", request: main, heading: "Where to eat or go", avoid: !!contextPhrase });
  }
  if (!steps.length && /\b(budget|left this month|remaining)\b/.test(mq)) {
    steps.push({ agent: "expense-tracking", request: main, heading: "Your budget" });
  }
  return steps;
}

async function runLocal(input: OrchestratorInput, run: Run): Promise<OrchestratorResult> {
  const { user, message } = input;
  const steps = (await Promise.all(splitClauses(message).map(planClause))).flat();
  if (steps.length === 0 && /^\s*(thanks|thank you|thx|shukriya)\b/i.test(message)) {
    return run.finish("local", "You're welcome! Ask me anything else about campus events, your spending or where to go.");
  }
  if (steps.length === 0 && /^\s*(hi|hello|hey|salaam|salam|assalam\S*|good (morning|afternoon|evening))\b/i.test(message)) {
    const can = user.role === "STUDENT"
      ? "look up campus events and societies, log and summarise your spending, and suggest meals or trips that fit your budget"
      : "look up campus events and societies";
    return run.finish("local", `Hi! I'm the Gikronicles main agent. I can ${can}, and I can combine them in one question. What would you like to know?`);
  }
  if (steps.length === 0) {
    // Nothing matched a specialist agent: try the knowledge base before giving up.
    run.emit({ type: "route", agents: ["campus-knowledge"] });
    const res = await run.delegate("campus-knowledge", message);
    if (res.citations?.length) return run.finish("local", res.reply);
  }
  if (steps.length === 0) {
    const examples = user.role === "STUDENT"
      ? `"What events are happening this week?", "Log 350 PKR at Campus Cafe", "Suggest a dinner spot under 700 PKR" or "How do I set my monthly budget?".`
      : `"What events are happening this week?" or "Tell me about the Science Society".`;
    return run.finish("local", `I couldn't find that in the knowledge base, and I couldn't tell which agent it needs. Try ${examples}`);
  }

  run.emit({
    type: "route",
    agents: [...new Set(steps.filter((s) => s.agent === "societies-events" || s.agent === "campus-knowledge" || user.role === "STUDENT").map((s) => s.agent))],
  });


  const sections: { heading: string; text: string }[] = [];
  let avoid: string[] = [];

  for (const step of steps) {
    if (step.agent !== "societies-events" && step.agent !== "campus-knowledge" && user.role !== "STUDENT") {
      if (!sections.some((s) => s.heading === "Not available")) sections.push({ heading: "Not available", text: STUDENT_ONLY });
      continue;
    }
    const res = await run.delegate(step.agent, step.request, { avoidCategories: step.avoid ? avoid : undefined });

    if (step.context) {
      // The Expense agent's numbers decide how the next (Trip) request is shaped.
      const sum = await getSpendingSummary(user.id, "last_30_days");
      const lines = [firstLine(res.reply)];
      if (sum.total === 0) {
        lines.push("Nothing is logged for the last 30 days, so I didn't adjust the suggestion.");
      } else if (step.context === "ALL") {
        lines.push(`Overall you spent ${formatPKR(sum.total)} in the last 30 days.`);
      } else {
        const share = sum.byCategory[step.context] / sum.total;
        const label = EXPENSE_CATEGORY_LABELS[step.context];
        if (share >= 0.25) {
          avoid = [step.context];
          lines.push(`${label} is ${Math.round(share * 100)}% of your last 30 days of spending, so I steered the suggestion away from it.`);
        } else {
          lines.push(`${label} is only ${Math.round(share * 100)}% of your last 30 days of spending, so it is still a fine option.`);
        }
      }
      sections.push({ heading: step.heading, text: lines.join("\n") });
    } else {
      sections.push({ heading: step.heading, text: res.reply });
    }
  }

  const reply = sections.length === 1 ? sections[0].text : sections.map((s) => `${s.heading}\n${s.text}`).join("\n\n");
  return run.finish("local", reply);
}
