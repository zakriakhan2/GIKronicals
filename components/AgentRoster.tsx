const AGENTS = [
  { name: "Societies & Events Agent", detail: "Event Q&A and society background", stage: 2 },
  { name: "Expense Tracking Agent", detail: "Logging, summaries and cost estimates", stage: 3 },
  { name: "Trip & Dine Planner Agent", detail: "Recommendations with budget checks", stage: 4 },
  { name: "Campus Knowledge Agent", detail: "RAG answers with citations", stage: 5 },
  { name: "Main Coordinating Agent", detail: "Routes requests and combines answers", stage: 5 },
];

export function AgentRoster({ currentStage = 5 }: { currentStage?: number }) {
  return (
    <section className="card p-5" aria-labelledby="agents-heading">
      <h2 id="agents-heading" className="text-base font-semibold">Your agents</h2>
      <p className="mt-1 text-sm text-slate-400">All five are live. The Command Hub uses them together.</p>
      <ul className="mt-4 divide-y divide-navy-700">
        {AGENTS.map((a) => (
          <li key={a.name} className="flex items-center justify-between gap-3 py-3">
            <div>
              <p className="text-sm font-medium text-white">{a.name}</p>
              <p className="text-xs text-slate-400">{a.detail}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
              a.stage <= currentStage ? "bg-brand/15 text-brand-light" : "bg-navy-800 text-slate-400"}`}>
              {a.stage <= currentStage ? "Live" : `Stage ${a.stage}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
