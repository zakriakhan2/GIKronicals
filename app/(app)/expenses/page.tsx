import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getExpenseOverview } from "@/lib/services/expense-service";
import { EXPENSE_CATEGORY_COLORS, EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@/lib/constants";
import { formatEventDate, formatPKR, pktDateKey } from "@/lib/utils";
import QuickLog from "@/components/QuickLog";
import BudgetForm from "@/components/BudgetForm";
import ExpenseAgentPanel from "@/components/ExpenseAgentPanel";
import DeleteExpenseButton from "@/components/DeleteExpenseButton";
import { DailyBars } from "@/components/charts/DailyBars";
import { CategoryDonut } from "@/components/charts/CategoryDonut";

export const metadata: Metadata = { title: "Expenses" };
export const dynamic = "force-dynamic";

const RANGES = [
  { key: "week", label: "Last 7 days" },
  { key: "month", label: "This month" },
  { key: "30d", label: "Last 30 days" },
] as const;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export default async function ExpensesPage({ searchParams }: { searchParams: { range?: string } }) {
  const user = await requireUser("STUDENT");
  const range = RANGES.find((r) => r.key === searchParams.range)?.key ?? "month";
  const o = await getExpenseOverview(user.id, range);
  const b = o.budget;
  const todayKey = pktDateKey(new Date());

  const barColor = b.status === "over" ? "#F87171" : b.status === "tight" ? "#FBBF24" : "#FF6B00";
  const budgetText =
    b.status === "no_budget" ? "No budget set"
    : b.status === "over" ? `${formatPKR(-b.remaining)} over`
    : `${formatPKR(b.remaining)} left`;

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-semibold">Expenses</h1>
        <p className="mt-1 text-slate-400">Log what you spend at the mess, cafe, restaurants and on trips.</p>
      </header>

      <QuickLog />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Today" value={formatPKR(o.totals.today)} />
        <Stat label="Last 7 days" value={formatPKR(o.totals.week)} />
        <Stat label="This month" value={formatPKR(o.totals.month)} />
        <Stat label="Budget" value={budgetText} hint={b.dailyAllowance !== null && b.status !== "over" ? `About ${formatPKR(b.dailyAllowance)} a day for ${b.daysLeft} days` : undefined} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <section className="card p-5" aria-labelledby="daily-h">
            <h2 id="daily-h" className="mb-3 text-base font-semibold">Daily spending, last 14 days</h2>
            <DailyBars days={o.daily} todayKey={todayKey} />
          </section>

          <section className="card p-5" aria-labelledby="cat-h">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 id="cat-h" className="text-base font-semibold">Where it went</h2>
              <div className="flex rounded-lg border border-navy-600 p-1 text-xs" role="group" aria-label="Time range">
                {RANGES.map((r) => (
                  <Link key={r.key} href={`/expenses?range=${r.key}`} aria-current={range === r.key ? "true" : undefined}
                    className={`rounded-md px-2.5 py-1 font-medium ${range === r.key ? "bg-brand text-navy-950" : "text-slate-300 hover:bg-navy-800"}`}>
                    {r.label}
                  </Link>
                ))}
              </div>
            </div>
            <CategoryDonut byCategory={o.range.byCategory} total={o.range.total} />
            <p className="mt-4 text-sm text-slate-400">{formatPKR(o.range.total)} across {o.range.count} {o.range.count === 1 ? "entry" : "entries"}.</p>
          </section>

          <section className="card p-5" aria-labelledby="recent-h">
            <h2 id="recent-h" className="text-base font-semibold">Entries in this range</h2>
            {o.range.expenses.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">Nothing logged in this range yet. Use a quick-log button above.</p>
            ) : (
              <ul className="mt-2 divide-y divide-navy-700">
                {o.range.expenses.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: EXPENSE_CATEGORY_COLORS[e.category as ExpenseCategory] }} aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{EXPENSE_CATEGORY_LABELS[e.category as ExpenseCategory] ?? e.category}{e.note ? `: ${e.note}` : ""}</p>
                        <p className="text-xs text-slate-400">{formatEventDate(e.spentAt)}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-4">
                      <span className="text-sm font-medium text-white">{formatPKR(e.amount)}</span>
                      <DeleteExpenseButton id={e.id} label={`${formatPKR(e.amount)} entry`} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <ExpenseAgentPanel />

          <section className="card p-5" aria-labelledby="budget-h">
            <h2 id="budget-h" className="mb-4 text-base font-semibold">Monthly budget</h2>
            {b.status !== "no_budget" && (
              <div className="mb-4">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-300">{formatPKR(b.spentThisMonth)} of {formatPKR(b.monthlyBudget)}</span>
                  <span className="text-slate-400">{b.percentUsed}%</span>
                </div>
                <div className="mt-2 h-2.5 rounded-full bg-navy-800" role="progressbar" aria-valuenow={Math.min(b.percentUsed, 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Budget used">
                  <div className="h-2.5 rounded-full" style={{ width: `${Math.min(b.percentUsed, 100)}%`, background: barColor }} />
                </div>
              </div>
            )}
            <BudgetForm current={b.monthlyBudget} />
          </section>
        </div>
      </div>
    </div>
  );
}
