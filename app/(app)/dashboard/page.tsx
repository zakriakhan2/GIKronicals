import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AgentRoster } from "@/components/AgentRoster";
import HubPrompt from "@/components/HubPrompt";
import {
  EXPENSE_CATEGORIES, EXPENSE_CATEGORY_COLORS, EXPENSE_CATEGORY_LABELS,
  EVENT_CATEGORY_LABELS, SOCIETY_CATEGORY_LABELS, type EventCategory, type Role, type SocietyCategory,
} from "@/lib/constants";
import { formatEventDate, formatPKR } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const DAY = 24 * 3600 * 1000;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-1 font-display text-3xl font-semibold text-white">{value}</p>
    </div>
  );
}

function EventRow({ id, title, meta, when, category }: { id: string; title: string; meta: string; when: Date; category: string }) {
  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <Link href={`/events/${id}`} className="block truncate text-sm font-medium text-white hover:text-brand-light">{title}</Link>
        <p className="text-xs text-slate-400">{meta}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm text-slate-200">{formatEventDate(when)}</p>
        <p className="text-xs text-brand-light">{EVENT_CATEGORY_LABELS[category as EventCategory] ?? category}</p>
      </div>
    </li>
  );
}

export default async function DashboardPage() {
  const user = await requireUser();
  const now = new Date();

  if (user.role === "SOCIETY") {
    const society = user.society;
    const events = society
      ? await prisma.event.findMany({ where: { societyId: society.id }, orderBy: { startsAt: "asc" } })
      : [];
    const upcoming = events.filter((e) => e.startsAt >= now);

    return (
      <div className="space-y-8">
        <header>
          <h1 className="text-3xl font-semibold">{user.name}</h1>
          <p className="mt-1 text-slate-400">
            {society ? SOCIETY_CATEGORY_LABELS[society.category as SocietyCategory] : "Society account"}
            {society?.affiliation ? `, affiliated with ${society.affiliation}` : ""}
          </p>
        </header>

        <HubPrompt role={user.role as Role} />

        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Upcoming events" value={String(upcoming.length)} />
          <Stat label="Past events listed" value={String(events.length - upcoming.length)} />
          <Stat label="All events" value={String(events.length)} />
        </div>

        <div className="grid gap-6 lg:grid-cols-5">
          <section className="card p-5 lg:col-span-3" aria-labelledby="your-events">
            <h2 id="your-events" className="text-base font-semibold">Your upcoming events</h2>
            {upcoming.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">
                You have no upcoming events. <Link href="/portal/new" className="text-brand-light hover:underline">Post your first one</Link> so students can find it.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-navy-700">
                {upcoming.map((e) => <EventRow key={e.id} id={e.id} title={e.title} meta={e.venue} when={e.startsAt} category={e.category} />)}
              </ul>
            )}
          </section>
          <div className="space-y-6 lg:col-span-2">
            <section className="card p-5" aria-labelledby="about-society">
              <h2 id="about-society" className="text-base font-semibold">About your society</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{society?.background}</p>
            </section>
            <AgentRoster />
          </div>
        </div>
      </div>
    );
  }

  // Student view
  const since = new Date(now.getTime() - 30 * DAY);
  const horizon = new Date(now.getTime() + 30 * DAY);
  const [upcoming, upcomingCount, totals, placeCount] = await Promise.all([
    prisma.event.findMany({
      where: { startsAt: { gte: now } }, orderBy: { startsAt: "asc" }, take: 5,
      include: { society: { select: { shortName: true } } },
    }),
    prisma.event.count({ where: { startsAt: { gte: now, lte: horizon } } }),
    prisma.expense.groupBy({ by: ["category"], where: { userId: user.id, spentAt: { gte: since } }, _sum: { amount: true } }),
    prisma.place.count(),
  ]);

  const byCategory = EXPENSE_CATEGORIES.map((c) => ({
    key: c,
    total: totals.find((t) => t.category === c)?._sum.amount ?? 0,
  }));
  const grandTotal = byCategory.reduce((sum, c) => sum + c.total, 0);
  const firstName = user.name.split(" ")[0];

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-semibold">Salaam, {firstName}</h1>
        <p className="mt-1 text-slate-400">Here is what is coming up and where your money went this month.</p>
      </header>

        <HubPrompt role={user.role as Role} />

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Events in the next 30 days" value={String(upcomingCount)} />
        <Stat label="Spent in the last 30 days" value={formatPKR(grandTotal)} />
        <Stat label="Nearby places tracked" value={String(placeCount)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-3" aria-labelledby="up-next">
          <h2 id="up-next" className="text-base font-semibold">Up next on campus</h2>
          {upcoming.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">No upcoming events yet. Societies will post them here.</p>
          ) : (
            <ul className="mt-2 divide-y divide-navy-700">
              {upcoming.map((e) => (
                <EventRow key={e.id} id={e.id} title={e.title} meta={`${e.society.shortName}, ${e.venue}`} when={e.startsAt} category={e.category} />
              ))}
            </ul>
          )}
          <Link href="/events" className="mt-3 inline-block text-sm text-brand-light hover:underline">Open the full calendar</Link>
        </section>

        <div className="space-y-6 lg:col-span-2">
          <section className="card p-5" aria-labelledby="spend">
            <div className="flex items-center justify-between gap-3">
              <h2 id="spend" className="text-base font-semibold">Spending by category</h2>
              <Link href="/expenses" className="text-sm text-brand-light hover:underline">Open tracker</Link>
            </div>
            {grandTotal === 0 ? (
              <p className="mt-3 text-sm text-slate-400">Nothing logged in the last 30 days.</p>
            ) : (
              <ul className="mt-4 space-y-4">
                {byCategory.map((c) => (
                  <li key={c.key}>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-300">{EXPENSE_CATEGORY_LABELS[c.key]}</span>
                      <span className="font-medium text-white">{formatPKR(c.total)}</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-navy-800" role="img"
                      aria-label={`${EXPENSE_CATEGORY_LABELS[c.key]}: ${Math.round((c.total / grandTotal) * 100)}% of spending`}>
                      <div className="h-2 rounded-full" style={{ width: `${(c.total / grandTotal) * 100}%`, background: EXPENSE_CATEGORY_COLORS[c.key] }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <AgentRoster />
        </div>
      </div>
    </div>
  );
}
