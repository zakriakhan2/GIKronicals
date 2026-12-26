import type { Place } from "@prisma/client";
import { prisma } from "@/lib/db";
import { categoryForPlace, type BudgetStatus, type CostEstimate } from "@/lib/services/expense-service";
import type { ExpenseLink } from "@/lib/agents/expense-link";
import type { Feasibility, Recommendation } from "@/lib/agents/types";
import { formatPKR } from "@/lib/utils";

export type PlaceQuery = { kind?: "DINE" | "TRIP"; maxCost?: number; maxKm?: number; keywords?: string[] };

const haystack = (p: Place) => `${p.name} ${p.category} ${p.tags} ${p.description}`.toLowerCase();
const stem = (w: string) => w.toLowerCase().replace(/s$/, "");

/** Filters the place catalog and ranks by how many keywords match, then by price. */
export async function searchPlaces(q: PlaceQuery): Promise<Place[]> {
  const places = await prisma.place.findMany({
    where: {
      ...(q.kind ? { kind: q.kind } : {}),
      ...(q.maxCost ? { avgCost: { lte: q.maxCost } } : {}),
      ...(q.maxKm ? { distanceKm: { lte: q.maxKm } } : {}),
    },
  });
  const words = (q.keywords ?? []).map(stem).filter((w) => w.length >= 2);
  const scored = places.map((p) => ({ p, score: words.filter((w) => haystack(p).includes(w)).length }));
  const kept = words.length ? scored.filter((s) => s.score > 0) : scored;
  return kept.sort((a, b) => b.score - a.score || a.p.avgCost - b.p.avgCost).map((s) => s.p);
}

/** Does this outing fit the student's remaining monthly budget? Judged on their own share (per person). */
export function assessFeasibility(est: CostEstimate, budget: BudgetStatus): Feasibility {
  const cost = est.perPerson.avg;
  const worst = est.perPerson.max;
  if (budget.status === "no_budget") {
    return { verdict: "no_budget", message: "Set a monthly budget on the Expenses page to see how this fits.", remainingBefore: null, remainingAfter: null, shortfall: null };
  }
  const remaining = budget.remaining;
  if (budget.status === "over" || cost > remaining) {
    const shortfall = Math.max(cost - Math.max(remaining, 0), 0);
    return {
      verdict: "over_budget", remainingBefore: remaining, remainingAfter: remaining - cost, shortfall,
      message: budget.status === "over"
        ? `You are already over this month's budget, and this adds about ${formatPKR(cost)}.`
        : `About ${formatPKR(shortfall)} more than the ${formatPKR(remaining)} you have left.`,
    };
  }
  const after = remaining - cost;
  if (cost > remaining * 0.4 || worst > remaining) {
    return {
      verdict: "tight", remainingBefore: remaining, remainingAfter: after, shortfall: null,
      message: worst > remaining
        ? `Fits on average, but the high end (${formatPKR(worst)}) would exceed the ${formatPKR(remaining)} you have left.`
        : `Uses ${Math.round((cost / remaining) * 100)}% of the ${formatPKR(remaining)} you have left.`,
    };
  }
  const perDay = Math.round(after / budget.daysLeft);
  return {
    verdict: "comfortable", remainingBefore: remaining, remainingAfter: after, shortfall: null,
    message: `Leaves ${formatPKR(after)} for the month, about ${formatPKR(perDay)} a day.`,
  };
}

/** Builds a recommendation by asking the Expense agent (via the link) for cost and budget status. */
export async function buildRecommendation(place: Place, link: ExpenseLink, people = 1): Promise<Recommendation | null> {
  const est = await link.estimate(place.name, people);
  if (!est) return null;
  const budget = await link.budget();
  return {
    placeId: place.id, name: place.name, kind: place.kind, category: place.category, location: place.location,
    description: place.description, distanceKm: place.distanceKm, durationMinutes: place.durationMinutes,
    expenseCategory: categoryForPlace(place),
    cost: {
      perPersonAvg: est.perPerson.avg, perPersonMin: est.perPerson.min, perPersonMax: est.perPerson.max,
      people: est.people, totalAvg: est.total.avg, personalAverage: est.personalAverage,
    },
    feasibility: assessFeasibility(est, budget),
  };
}

const RANK = { comfortable: 0, tight: 1, no_budget: 1, over_budget: 2 } as const;
export const rankByFit = (a: Recommendation, b: Recommendation) =>
  RANK[a.feasibility.verdict] - RANK[b.feasibility.verdict] || a.cost.perPersonAvg - b.cost.perPersonAvg;
