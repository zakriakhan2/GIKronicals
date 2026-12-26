import type { Place } from "@prisma/client";
import { prisma } from "@/lib/db";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/lib/constants";
import { addDaysKey, pktDateKey, pktDayBound } from "@/lib/utils";

export const MAX_AMOUNT = 200000;
export type CategoryTotals = Record<ExpenseCategory, number>;
export type SpendPeriod = "today" | "week" | "month" | "last_30_days";

const emptyTotals = (): CategoryTotals => ({ MESS: 0, CAMPUS_CAFE: 0, CAMPUS_RESTAURANT: 0, TRIP_OUTING: 0 });
const isCategory = (v: string): v is ExpenseCategory => (EXPENSE_CATEGORIES as readonly string[]).includes(v);

// ------------------------------------------------------------ categorisation

/** Which of the four expense categories a catalog place belongs to. Shared with the Trip & Dine agent. */
export function categoryForPlace(p: Pick<Place, "name" | "kind" | "distanceKm">): ExpenseCategory {
  const n = p.name.toLowerCase();
  if (n.includes("cafe")) return "CAMPUS_CAFE";
  if (n.includes("campus restaurants")) return "CAMPUS_RESTAURANT";
  if (p.kind === "DINE" && p.distanceKm <= 2) return "CAMPUS_RESTAURANT";
  return "TRIP_OUTING";
}

export function categoryFromText(text: string): ExpenseCategory | null {
  const t = text.toLowerCase();
  if (/\bmess\b/.test(t)) return "MESS";
  if (/\b(cafe|café|coffee|shake|latte|fries|sandwich)\b/.test(t)) return "CAMPUS_CAFE";
  if (/\b(trip|outing|tarbela|ghazi|topi|swabi|hike|bazaar|picnic|fare|taxi|bus|van)\b/.test(t)) return "TRIP_OUTING";
  if (/\b(restaurants?|biryani|karahi|burger|dinner|lunch|raju|ayan|rolls?|pizza)\b/.test(t)) return "CAMPUS_RESTAURANT";
  return null;
}

const norm = (s: string) => s.toLowerCase().replace(/'s\b/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const GENERIC = new Set(["campus", "area", "near", "viewpoint", "bazaar", "evening", "walk"]);

export function matchPlace<T extends { name: string }>(text: string, places: T[]): T | null {
  const t = norm(text);
  let best: { place: T; score: number } | null = null;
  for (const place of places) {
    const n = norm(place.name);
    let score = 0;
    if (t.includes(n)) score = 100 + n.length;
    else {
      const hits = n.split(" ").filter((w) => w.length >= 4 && !GENERIC.has(w) && new RegExp(`\\b${w}\\b`).test(t)).length;
      score = hits;
    }
    if (score > 0 && (!best || score > best.score)) best = { place, score };
  }
  return best?.place ?? null;
}

// ------------------------------------------------------------------ writing

export async function createExpense(
  userId: string,
  input: { amount: number; category: string; note?: string; placeName?: string | null; spentAt?: Date },
) {
  const amount = Math.round(input.amount);
  if (!Number.isFinite(amount) || amount < 1 || amount > MAX_AMOUNT) throw new Error(`Amount must be between 1 and ${MAX_AMOUNT.toLocaleString("en-US")} PKR.`);
  if (!isCategory(input.category)) throw new Error("Unknown expense category.");
  return prisma.expense.create({
    data: {
      userId, amount, category: input.category, note: (input.note ?? "").slice(0, 120),
      placeName: input.placeName ? input.placeName.slice(0, 60) : null, spentAt: input.spentAt ?? new Date(),
    },
  });
}

// ------------------------------------------------------------------ reading

function rangeFor(period: SpendPeriod, now: Date) {
  const today = pktDateKey(now);
  const startKey = period === "today" ? today : period === "week" ? addDaysKey(today, -6)
    : period === "last_30_days" ? addDaysKey(today, -29) : `${today.slice(0, 7)}-01`;
  const from = pktDayBound(startKey, false)!;
  const days = Math.round((pktDayBound(today, false)!.getTime() - from.getTime()) / 86400000) + 1;
  const labels: Record<SpendPeriod, string> = { today: "Today", week: "The last 7 days", month: "This month so far", last_30_days: "The last 30 days" };
  return { from, to: now, days, label: labels[period] };
}

export async function getSpendingSummary(userId: string, period: SpendPeriod = "month", category?: string, now = new Date()) {
  const { from, to, days, label } = rangeFor(period, now);
  const prevFrom = new Date(from.getTime() - (to.getTime() - from.getTime()));
  const catFilter = category && isCategory(category) ? { category } : {};
  const [rows, prev, biggest] = await Promise.all([
    prisma.expense.groupBy({ by: ["category"], where: { userId, spentAt: { gte: from, lte: to }, ...catFilter }, _sum: { amount: true }, _count: true }),
    prisma.expense.aggregate({ where: { userId, spentAt: { gte: prevFrom, lt: from }, ...catFilter }, _sum: { amount: true } }),
    prisma.expense.findFirst({ where: { userId, spentAt: { gte: from, lte: to }, ...catFilter }, orderBy: { amount: "desc" } }),
  ]);
  const byCategory = emptyTotals();
  let total = 0, count = 0;
  for (const r of rows) {
    if (isCategory(r.category)) byCategory[r.category] = r._sum.amount ?? 0;
    total += r._sum.amount ?? 0;
    count += r._count;
  }
  const previousTotal = prev._sum.amount ?? 0;
  const top = EXPENSE_CATEGORIES.reduce<ExpenseCategory | null>((a, c) => (byCategory[c] > (a ? byCategory[a] : 0) ? c : a), null);
  return {
    period, label, total, count, byCategory, days,
    dailyAverage: Math.round(total / days),
    previousTotal,
    changePct: previousTotal > 0 ? Math.round(((total - previousTotal) / previousTotal) * 100) : null,
    topCategory: top,
    biggest: biggest ? { amount: biggest.amount, category: biggest.category, note: biggest.note, spentAt: biggest.spentAt } : null,
  };
}

export async function getBudgetStatus(userId: string, now = new Date()) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { monthlyBudget: true } });
  const monthlyBudget = user?.monthlyBudget ?? 0;
  const today = pktDateKey(now);
  const [y, m, d] = today.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const daysLeft = daysInMonth - d + 1;
  const agg = await prisma.expense.aggregate({ where: { userId, spentAt: { gte: pktDayBound(`${today.slice(0, 7)}-01`, false)!, lte: now } }, _sum: { amount: true } });
  const spent = agg._sum.amount ?? 0;
  const remaining = monthlyBudget - spent;
  const percentUsed = monthlyBudget > 0 ? Math.round((spent / monthlyBudget) * 100) : 0;
  const monthElapsed = Math.round(((d - 1) / daysInMonth) * 100);
  const status: "no_budget" | "on_track" | "tight" | "over" =
    monthlyBudget <= 0 ? "no_budget" : spent > monthlyBudget ? "over" : percentUsed > Math.max(85, monthElapsed + 15) ? "tight" : "on_track";
  return {
    monthlyBudget, spentThisMonth: spent, remaining, percentUsed, daysLeft, status,
    dailyAllowance: monthlyBudget > 0 ? Math.max(Math.round(remaining / daysLeft), 0) : null,
  };
}

export async function listRecentExpenses(userId: string, limit = 10) {
  return prisma.expense.findMany({ where: { userId }, orderBy: { spentAt: "desc" }, take: Math.min(Math.max(limit, 1), 50) });
}

/** Everything the /expenses page needs, from a single query over the last 45 days. */
export async function getExpenseOverview(userId: string, range: "week" | "month" | "30d", now = new Date()) {
  const today = pktDateKey(now);
  const since = pktDayBound(addDaysKey(today, -44), false)!;
  const rows = await prisma.expense.findMany({ where: { userId, spentAt: { gte: since } }, orderBy: { spentAt: "desc" } });

  const sum = (from: Date) => rows.filter((r) => r.spentAt >= from).reduce((t, r) => t + r.amount, 0);
  const totals = {
    today: sum(pktDayBound(today, false)!),
    week: sum(pktDayBound(addDaysKey(today, -6), false)!),
    month: sum(pktDayBound(`${today.slice(0, 7)}-01`, false)!),
  };

  const daily = Array.from({ length: 14 }, (_, i) => {
    const key = addDaysKey(today, i - 13);
    return { key, total: 0, byCategory: emptyTotals() };
  });
  const index = new Map(daily.map((d, i) => [d.key, i]));
  for (const r of rows) {
    const i = index.get(pktDateKey(r.spentAt));
    if (i !== undefined && isCategory(r.category)) {
      daily[i].byCategory[r.category] += r.amount;
      daily[i].total += r.amount;
    }
  }

  const startKey = range === "week" ? addDaysKey(today, -6) : range === "30d" ? addDaysKey(today, -29) : `${today.slice(0, 7)}-01`;
  const rangeFrom = pktDayBound(startKey, false)!;
  const inRange = rows.filter((r) => r.spentAt >= rangeFrom);
  const byCategory = emptyTotals();
  for (const r of inRange) if (isCategory(r.category)) byCategory[r.category] += r.amount;

  return {
    totals, daily,
    range: { byCategory, total: inRange.reduce((t, r) => t + r.amount, 0), count: inRange.length, expenses: inRange.slice(0, 40) },
    budget: await getBudgetStatus(userId, now),
  };
}

// ------------------------------------------------------- inter-agent service

export type CostEstimate = {
  query: string;
  matched: { kind: "place" | "category"; name: string; placeId?: string; category: ExpenseCategory };
  perPerson: { avg: number; min: number; max: number };
  people: number;
  total: { avg: number; min: number; max: number };
  /** The student's own average spend per entry in this category over the last 60 days (null with under 3 entries). */
  personalAverage: number | null;
  basis: string;
};

const FALLBACK_COSTS: Record<ExpenseCategory, { avg: number; min: number; max: number }> = {
  MESS: { avg: 150, min: 80, max: 300 },
  CAMPUS_CAFE: { avg: 350, min: 150, max: 600 },
  CAMPUS_RESTAURANT: { avg: 550, min: 300, max: 900 },
  TRIP_OUTING: { avg: 1200, min: 500, max: 2500 },
};

/**
 * Cost estimate for a place name (e.g. "Tarbela Dam") or a category ("campus cafe", "trip").
 * Called by the Trip & Dine Planner agent. Returns null when nothing matches.
 */
export async function estimateOutingCost(placeOrCategory: string, opts: { people?: number; userId?: string } = {}): Promise<CostEstimate | null> {
  const places = await prisma.place.findMany();
  const place = matchPlace(placeOrCategory, places);
  let matched: CostEstimate["matched"];
  let perPerson: CostEstimate["perPerson"];
  let basis: string;

  if (place) {
    matched = { kind: "place", name: place.name, placeId: place.id, category: categoryForPlace(place) };
    perPerson = { avg: place.avgCost, min: place.minCost, max: place.maxCost };
    basis = `Typical per-person cost at ${place.name}`;
  } else {
    const category = categoryFromText(placeOrCategory);
    if (!category) return null;
    const group = places.filter((p) => categoryForPlace(p) === category);
    perPerson = group.length
      ? { avg: Math.round(group.reduce((t, p) => t + p.avgCost, 0) / group.length), min: Math.min(...group.map((p) => p.minCost)), max: Math.max(...group.map((p) => p.maxCost)) }
      : FALLBACK_COSTS[category];
    matched = { kind: "category", name: category, category };
    basis = group.length ? `Average across ${group.length} catalogued ${category.toLowerCase().replace("_", " ")} options` : "General estimate for this category";
  }

  let personalAverage: number | null = null;
  if (opts.userId) {
    const since = new Date(Date.now() - 60 * 86400000);
    const agg = await prisma.expense.aggregate({ where: { userId: opts.userId, category: matched.category, spentAt: { gte: since } }, _avg: { amount: true }, _count: true });
    if (agg._count >= 3 && agg._avg.amount) personalAverage = Math.round(agg._avg.amount);
  }

  const people = Math.min(Math.max(Math.round(opts.people ?? 1), 1), 20);
  return {
    query: placeOrCategory, matched, perPerson, people, personalAverage, basis,
    total: { avg: perPerson.avg * people, min: perPerson.min * people, max: perPerson.max * people },
  };
}

export type BudgetStatus = Awaited<ReturnType<typeof getBudgetStatus>>;
