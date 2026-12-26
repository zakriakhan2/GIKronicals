import type { Recommendation } from "@/lib/agents/types";
import { formatPKR } from "@/lib/utils";
import LogOutingButton from "./LogOutingButton";

const VERDICT = {
  comfortable: { label: "Fits your budget", cls: "bg-emerald-500/15 text-emerald-300" },
  tight: { label: "Tight on budget", cls: "bg-amber-500/15 text-amber-300" },
  over_budget: { label: "Over budget", cls: "bg-red-500/15 text-red-300" },
  no_budget: { label: "No budget set", cls: "bg-navy-800 text-slate-300" },
} as const;

const duration = (m: number | null) => (m ? (m >= 90 ? `about ${Math.round(m / 60)} h` : `about ${m} min`) : null);

export default function RecommendationCard({ rec }: { rec: Recommendation }) {
  const v = VERDICT[rec.feasibility.verdict];
  const time = duration(rec.durationMinutes);
  return (
    <article className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-white">{rec.name}</h3>
          <p className="text-xs text-slate-400">
            {rec.kind === "DINE" ? "Meal" : "Trip"} · {rec.category} · {rec.location} · {rec.distanceKm} km{time ? ` · ${time}` : ""}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${v.cls}`}>{v.label}</span>
      </div>

      <p className="mt-2 text-sm text-slate-300">{rec.description}</p>

      <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div className="flex justify-between gap-3"><dt className="text-slate-400">Typical cost</dt><dd className="text-white">{formatPKR(rec.cost.perPersonAvg)} per person</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-slate-400">Usual range</dt><dd className="text-white">{formatPKR(rec.cost.perPersonMin)} to {formatPKR(rec.cost.perPersonMax)}</dd></div>
        {rec.cost.people > 1 && (
          <div className="flex justify-between gap-3"><dt className="text-slate-400">Group of {rec.cost.people}</dt><dd className="text-white">about {formatPKR(rec.cost.totalAvg)}</dd></div>
        )}
        {rec.cost.personalAverage !== null && (
          <div className="flex justify-between gap-3"><dt className="text-slate-400">Your usual here</dt><dd className="text-white">{formatPKR(rec.cost.personalAverage)}</dd></div>
        )}
      </dl>

      <p className="mt-3 rounded-lg bg-navy-800 px-3 py-2 text-sm text-slate-200">
        <span className="text-xs text-slate-400">Budget check from the Expense agent: </span>
        {rec.feasibility.message}
      </p>

      <div className="mt-3">
        <LogOutingButton placeId={rec.placeId} amount={rec.cost.perPersonAvg} />
      </div>
    </article>
  );
}
