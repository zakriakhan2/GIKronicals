import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/db";
import { formatPKR, formatEventFull } from "@/lib/utils";
import { categoryForPlace, matchPlace } from "@/lib/services/expense-service";
import { EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@/lib/constants";
import { buildRecommendation, rankByFit, searchPlaces } from "@/lib/services/trip-service";
import { createExpenseLink, type ExpenseLink } from "./expense-link";
import { getLlm, type Llm } from "./llm";
import { createSkillKit, type SkillKit } from "@/lib/skills/loader";
import type { AgentResult, ChatTurn, Recommendation } from "./types";

const MAX_STEPS = 6;

export type TripAgentInput = {
  userId: string; message: string; history?: ChatTurn[];
  /** Expense categories to steer away from (set by the main agent from the student's spending). */
  avoidCategories?: string[];
  role?: string; skill?: string;
};

/**
 * Trip & Dine Planner sub-agent. Place discovery is its own job; every cost figure and budget check
 * is requested from the Expense Tracking agent through an ExpenseLink (agent-to-agent handoff).
 */
export async function askTripAgent(input: TripAgentInput): Promise<AgentResult> {
  const llm = getLlm();
  const kit = createSkillKit("trip-dine", input.role ?? "STUDENT", input.skill);
  let result: AgentResult | null = null;
  if (llm) {
    try {
      result = await runClaude(llm, input, kit);
    } catch (err) {
      console.error("[trip-agent] AI model call failed, using local mode:", err);
    }
  }
  if (!result) {
    result = await runLocal(input);
    // The rule-based planner already follows the outing-planner procedure (shortlist, budget check, verdict).
    if (result.recommendations?.length && (input.skill === "outing-planner" || /\b(group|friends|plan)\b/i.test(input.message))) kit.markUsed("outing-planner");
  }
  return { ...result, skillsUsed: [...kit.used] };
}

// ------------------------------------------------------------------ AI model mode

const TOOLS: Anthropic.Tool[] = [
  {
    name: "search_places",
    description: "Find meal spots and trip destinations around GIKI. Returns catalog info only (no budget check).",
    input_schema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["DINE", "TRIP"], description: "DINE for meals and snacks, TRIP for outings" },
        max_cost_per_person: { type: "integer", description: "PKR" },
        max_distance_km: { type: "number" },
        keywords: { type: "array", items: { type: "string" }, description: "Cuisine or vibe words such as bbq, fish, scenic, hike, cafe" },
        limit: { type: "integer" },
      },
    },
  },
  {
    name: "check_budget_fit",
    description: "Asks the Expense Tracking agent for the cost estimate of a place and checks it against the student's remaining monthly budget. Call this for every place you recommend.",
    input_schema: {
      type: "object",
      properties: { place_name: { type: "string" }, people: { type: "integer", description: "Group size, default 1" } },
      required: ["place_name"],
    },
  },
  { name: "get_budget_status", description: "Asks the Expense Tracking agent for the student's current monthly budget status.", input_schema: { type: "object", properties: {} } },
];

async function runClaude(llm: Llm, { userId, message, history = [], avoidCategories = [] }: TripAgentInput, kit: SkillKit): Promise<AgentResult> {
  const client = llm.client;
  const link = createExpenseLink(userId);
  const recs = new Map<string, Recommendation>();
  const toolsUsed: string[] = [];

  const execute = async (name: string, raw: unknown): Promise<unknown> => {
    const a = (raw ?? {}) as Record<string, unknown>;
    try {
      if (name === "search_places") {
        const kind = a.kind === "DINE" || a.kind === "TRIP" ? a.kind : undefined;
        const places = await searchPlaces({
          kind, maxCost: Number(a.max_cost_per_person) || undefined, maxKm: Number(a.max_distance_km) || undefined,
          keywords: Array.isArray(a.keywords) ? a.keywords.map(String) : [],
        });
        return places.slice(0, Math.min(Math.max(Number(a.limit) || 6, 1), 10)).map((p) => ({
          name: p.name, kind: p.kind, category: p.category, location: p.location, distanceKm: p.distanceKm, description: p.description,
        }));
      }
      if (name === "check_budget_fit") {
        const place = matchPlace(String(a.place_name ?? ""), await prisma.place.findMany());
        if (!place) return { error: "No catalogued place matches that name." };
        const rec = await buildRecommendation(place, link, Math.min(Math.max(Number(a.people) || 1, 1), 20));
        if (!rec) return { error: "The Expense agent had no estimate for that place." };
        recs.set(rec.placeId, rec);
        return rec;
      }
      if (name === "get_budget_status") return await link.budget();
      return { error: `Unknown tool ${name}` };
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Tool failed" };
    }
  };

  const system = [
    "You are the Trip & Dine Planner Agent inside Gikronicles, helping a GIKI student (Topi, Pakistan) choose where to eat or go for a short outing.",
    "Find places with search_places, then call check_budget_fit for each place you recommend (at most 3). That tool hands off to the Expense Tracking agent for cost estimates and the student's budget. Never invent prices or budget numbers.",
    "Respect the student's budget and distance limits. Prefer options whose verdict is comfortable. Only suggest a tight or over-budget option if nothing else fits, and say so plainly.",
    "Costs are per person and are the student's own share. Distances are approximate. Keep the reply under about 110 words, plain text. The app shows full cards for each checked place, so don't repeat every detail.",
    avoidCategories.length ? `Avoid places in these expense categories if other options exist: ${avoidCategories.join(", ")}.` : "",
    `Today is ${formatEventFull(new Date())} (Pakistan time).`,
    kit.prompt,
  ].filter(Boolean).join("\n");

  const messages: Anthropic.MessageParam[] = [...history.map((h) => ({ role: h.role, content: h.content })), { role: "user", content: message }];

  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await client.messages.create({ model: llm.model, max_tokens: 1024, system, tools: [...TOOLS, ...kit.tools], messages });
    if (res.stop_reason !== "tool_use") {
      const reply = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
      return { reply: reply || "I couldn't find a good match.", mode: "ai", toolsUsed, sources: [], recommendations: [...recs.values()].sort(rankByFit), handoffs: link.handoffs };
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
  return { reply: "That took more steps than I can do in one go. Try a simpler request.", mode: "ai", toolsUsed, sources: [], recommendations: [...recs.values()], handoffs: link.handoffs };
}

// ------------------------------------------------------------------ Local mode

const VIBE_WORDS = [
  "bbq", "chapli", "kabab", "fish", "karahi", "desi", "biryani", "cafe", "coffee", "snacks", "fast food", "chai", "street food",
  "scenic", "lake", "hike", "hiking", "nature", "sunset", "photos", "dam", "landmark", "shopping", "bazaar", "city", "group", "quick", "local",
];

function parseBudget(q: string): number | undefined {
  const patterns = [
    /(?:under|below|less than|within|max(?:imum)?|budget(?: of)?|up to|at most|not more than|nothing over|no more than|around)\s*(?:pkr|rs\.?)?\s*(\d[\d,]*(?:\.\d+)?)(\s?k\b)?(?!\d)(?!\s*km)/g,
    /(\d[\d,]*(?:\.\d+)?)(\s?k\b)?\s*(?:pkr|rs\.?)/g,
  ];
  for (const re of patterns) {
    for (const m of q.matchAll(re)) {
      const v = Math.round(parseFloat(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1));
      if (v >= 50) return v;
    }
  }
  return undefined;
}

function parseKm(q: string): number | undefined {
  const m = q.match(/(\d+(?:\.\d+)?)\s*km/);
  if (m) return parseFloat(m[1]);
  return /\b(nearby|near|close|walking distance|walkable|on campus|on-campus)\b/.test(q) ? 2 : undefined;
}

function parseKind(q: string): "DINE" | "TRIP" | undefined {
  const trip = /\b(trip|outing|day trip|hike|sightseeing|visit|explore|tour|weekend|picnic|scenic|view|dam|lake)\b/.test(q);
  const dine = /\b(dinner|lunch|breakfast|eat|food|meal|hungry|restaurant|cafe|snack|snacks|coffee|chai|biryani|karahi|kabab|bbq)\b/.test(q);
  return trip && !dine ? "TRIP" : dine && !trip ? "DINE" : undefined;
}

function parsePeople(q: string): number {
  const withFriends = q.match(/with\s+(\d+)\s+friends/);
  if (withFriends) return Math.min(parseInt(withFriends[1], 10) + 1, 20);
  const m = q.match(/(\d+)\s*(?:people|persons?|friends|of us|guys)/) ?? q.match(/\bfor\s+(\d+)\b/);
  return m ? Math.min(Math.max(parseInt(m[1], 10), 1), 20) : 1;
}

async function runLocal({ userId, message, avoidCategories = [] }: TripAgentInput): Promise<AgentResult> {
  const q = message.toLowerCase();
  const link: ExpenseLink = createExpenseLink(userId);
  const done = (reply: string, recommendations: Recommendation[] = []): AgentResult => ({
    reply, mode: "local", toolsUsed: ["search_places", "check_budget_fit"], sources: [], recommendations, handoffs: link.handoffs,
  });
  const people = parsePeople(q);

  // 1. "Can I afford Tarbela?" style questions about one named place
  const named = matchPlace(q, await prisma.place.findMany());
  if (named && /(afford|worth|can i|should i|enough|how much|cost|fit|budget)/.test(q)) {
    const rec = await buildRecommendation(named, link, people);
    if (rec) return done(`${rec.name}: about ${formatPKR(rec.cost.perPersonAvg)} per person. ${rec.feasibility.message}`, [rec]);
  }

  // 2. Recommendations
  const maxCost = parseBudget(q);
  const maxKm = parseKm(q);
  const kind = parseKind(q);
  const keywords = VIBE_WORDS.filter((w) => q.includes(w));
  const notes: string[] = [];

  let places = await searchPlaces({ kind, maxCost, maxKm, keywords });
  if (!places.length && keywords.length) {
    places = await searchPlaces({ kind, maxCost, maxKm });
    if (places.length) notes.push(`Nothing matched "${keywords.join(", ")}" exactly, so these are the closest fits.`);
  }
  if (!places.length && maxKm) {
    places = await searchPlaces({ kind, maxCost, keywords });
    if (places.length) notes.push(`Nothing within ${maxKm} km, so I widened the distance.`);
  }
  if (!places.length && maxCost) {
    places = (await searchPlaces({ kind, maxKm })).slice(0, 3);
    if (places.length) notes.push(`Nothing under ${formatPKR(maxCost)} per person, so here are the cheapest alternatives.`);
  }
  if (avoidCategories.length) {
    const kept = places.filter((p) => !avoidCategories.includes(categoryForPlace(p)));
    if (kept.length) {
      if (kept.length < places.length) notes.push(`Left out ${avoidCategories.map((c) => EXPENSE_CATEGORY_LABELS[c as ExpenseCategory] ?? c).join(" and ")} options, since that is where much of your spending has gone.`);
      places = kept;
    }
  }
  if (!places.length) return done("I couldn't find a place that matches. Try loosening the budget or distance, or ask for meals or trips in general.");

  const built = await Promise.all(places.slice(0, 6).map((p) => buildRecommendation(p, link, people)));
  const recs = built.filter((r): r is Recommendation => r !== null).sort(rankByFit).slice(0, 3);
  const budget = await link.budget();

  const header = `Here ${recs.length === 1 ? "is 1 option" : `are ${recs.length} options`}${maxCost ? ` under ${formatPKR(maxCost)} per person` : ""}${maxKm ? ` within about ${maxKm} km` : ""}:`;
  const lines = [header, `Best fit: ${recs[0].name}. ${recs[0].feasibility.message}`, ...notes];
  if (budget.status !== "no_budget") {
    lines.push(`Budget check from the Expense agent: ${formatPKR(Math.max(budget.remaining, 0))} left this month${budget.dailyAllowance !== null ? `, about ${formatPKR(budget.dailyAllowance)} a day` : ""}.`);
  }
  return done(lines.join("\n"), recs);
}
