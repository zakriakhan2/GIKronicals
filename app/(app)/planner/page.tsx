import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createExpenseLink } from "@/lib/agents/expense-link";
import { buildRecommendation, rankByFit, searchPlaces } from "@/lib/services/trip-service";
import type { Recommendation } from "@/lib/agents/types";
import { formatPKR } from "@/lib/utils";
import RecommendationCard from "@/components/RecommendationCard";
import TripAgentPanel from "@/components/TripAgentPanel";

export const metadata: Metadata = { title: "Trip & Dine" };
export const dynamic = "force-dynamic";

type Params = { kind?: string; maxBudget?: string; maxKm?: string; q?: string; people?: string; sort?: string };

const DISTANCES = [
  { v: "", label: "Any distance" },
  { v: "1", label: "Up to 1 km" },
  { v: "2", label: "Up to 2 km (nearby)" },
  { v: "7", label: "Up to 7 km (Topi)" },
  { v: "15", label: "Up to 15 km (Ghazi)" },
  { v: "30", label: "Up to 30 km (day trip)" },
];

export default async function PlannerPage({ searchParams }: { searchParams: Params }) {
  const user = await requireUser("STUDENT");
  const kind = searchParams.kind === "DINE" || searchParams.kind === "TRIP" ? searchParams.kind : undefined;
  const maxCost = Number(searchParams.maxBudget) > 0 ? Math.round(Number(searchParams.maxBudget)) : undefined;
  const maxKm = Number(searchParams.maxKm) > 0 ? Number(searchParams.maxKm) : undefined;
  const people = Math.min(Math.max(Math.round(Number(searchParams.people) || 1), 1), 20);
  const sort = searchParams.sort === "cost" || searchParams.sort === "distance" ? searchParams.sort : "fit";
  const keywords = (searchParams.q ?? "").split(/[\s,]+/).filter(Boolean);
  const hasFilters = !!(kind || maxCost || maxKm || keywords.length || people > 1);

  // Place discovery is the Trip agent's job; every price and budget check comes from the Expense agent.
  const link = createExpenseLink(user.id);
  const places = await searchPlaces({ kind, maxCost, maxKm, keywords });
  const built = await Promise.all(places.map((p) => buildRecommendation(p, link, people)));
  const recs = built.filter((r): r is Recommendation => r !== null);
  if (sort === "cost") recs.sort((a, b) => a.cost.perPersonAvg - b.cost.perPersonAvg);
  else if (sort === "distance") recs.sort((a, b) => a.distanceKm - b.distanceKm);
  else recs.sort(rankByFit);
  const budget = await link.budget();

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Trip & Dine</h1>
        <p className="mt-1 text-slate-400">Find a meal or an outing near GIKI, with each option checked against your budget.</p>
      </header>

      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        {budget.status === "no_budget" ? (
          <p className="text-sm text-slate-300">You haven't set a monthly budget, so options can't be checked for fit. <Link href="/expenses" className="text-brand-light hover:underline">Set one on the Expenses page.</Link></p>
        ) : (
          <p className="text-sm text-slate-300">
            <span className="font-medium text-white">{budget.remaining >= 0 ? `${formatPKR(budget.remaining)} left this month` : `${formatPKR(-budget.remaining)} over budget`}</span>
            {budget.dailyAllowance !== null && budget.remaining > 0 && <span className="text-slate-400">, about {formatPKR(budget.dailyAllowance)} a day for {budget.daysLeft} days</span>}
          </p>
        )}
        <p className="text-xs text-slate-400">Costs and budget come from the Expense agent.</p>
      </div>

      <form method="get" className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="kind" className="label">I want</label>
          <select id="kind" name="kind" defaultValue={kind ?? ""} className="input">
            <option value="">Meals and trips</option>
            <option value="DINE">A meal or snack</option>
            <option value="TRIP">A trip or outing</option>
          </select>
        </div>
        <div>
          <label htmlFor="maxBudget" className="label">Max per person (PKR)</label>
          <input id="maxBudget" name="maxBudget" type="number" min={0} inputMode="numeric" defaultValue={maxCost} className="input" placeholder="e.g. 700" />
        </div>
        <div>
          <label htmlFor="maxKm" className="label">Distance</label>
          <select id="maxKm" name="maxKm" defaultValue={maxKm ? String(maxKm) : ""} className="input">
            {DISTANCES.map((d) => <option key={d.v} value={d.v}>{d.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="people" className="label">People going</label>
          <input id="people" name="people" type="number" min={1} max={20} defaultValue={people} className="input" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="q" className="label">Cuisine or vibe</label>
          <input id="q" name="q" defaultValue={searchParams.q} className="input" placeholder="e.g. bbq, fish, scenic, cafe, hike" />
        </div>
        <div>
          <label htmlFor="sort" className="label">Sort by</label>
          <select id="sort" name="sort" defaultValue={sort} className="input">
            <option value="fit">Best fit for my budget</option>
            <option value="cost">Lowest cost</option>
            <option value="distance">Nearest</option>
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className="btn-primary">Apply</button>
          {hasFilters && <Link href="/planner" className="btn-ghost">Clear</Link>}
        </div>
      </form>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1 lg:col-start-3 lg:row-start-1">
          <div className="lg:sticky lg:top-6"><TripAgentPanel /></div>
        </div>
        <div className="min-w-0 space-y-4 lg:col-span-2 lg:col-start-1 lg:row-start-1">
          {recs.length === 0 ? (
            <div className="card p-8 text-center">
              <p className="font-medium text-white">Nothing matches those filters.</p>
              <p className="mt-1 text-sm text-slate-400">Raise the budget, allow a longer distance, or clear the cuisine and vibe words.</p>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-400">{recs.length} {recs.length === 1 ? "option" : "options"}{people > 1 ? ` for a group of ${people}` : ""}. Logging an outing records your own share (the per-person cost).</p>
              {recs.map((r) => <RecommendationCard key={r.placeId} rec={r} />)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
