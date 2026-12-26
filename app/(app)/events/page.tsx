import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildEventWhere } from "@/lib/events";
import { EVENT_CATEGORIES, EVENT_CATEGORY_LABELS, type EventCategory } from "@/lib/constants";
import { formatEventDate, pktDateKey } from "@/lib/utils";
import EventAgentPanel from "@/components/EventAgentPanel";

export const metadata: Metadata = { title: "Events calendar" };
export const dynamic = "force-dynamic";

type Params = Record<string, string | undefined>;
const PKT = "Asia/Karachi";
const SUGGESTIONS = [
  "What events are happening this week?",
  "Which society is hosting SoftCom?",
  "How did past editions of ENOVATE go?",
  "Tell me about the Science Society",
];

export default async function EventsPage({ searchParams }: { searchParams: Params }) {
  await requireUser();
  const sp = searchParams;
  const view = sp.view === "month" ? "month" : "list";
  const scope = sp.scope === "past" || sp.scope === "all" ? sp.scope : "upcoming";
  const nowKey = pktDateKey(new Date());
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? (sp.month as string) : nowKey.slice(0, 7);

  const href = (o: Params) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...o })) if (v) p.set(k, v);
    const s = p.toString();
    return `/events${s ? `?${s}` : ""}`;
  };

  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const where = buildEventWhere(
    view === "month"
      ? { q: sp.q, society: sp.society, category: sp.category, from: `${month}-01`, to: `${month}-${String(daysInMonth).padStart(2, "0")}` }
      : { q: sp.q, society: sp.society, category: sp.category, from: sp.from, to: sp.to, scope },
  );

  const [societies, events] = await Promise.all([
    prisma.society.findMany({ orderBy: { shortName: "asc" }, select: { id: true, shortName: true } }),
    prisma.event.findMany({
      where, include: { society: { select: { shortName: true } } },
      orderBy: { startsAt: view === "list" && scope === "past" ? "desc" : "asc" }, take: 200,
    }),
  ]);

  const hasFilters = !!(sp.q || sp.society || sp.category || sp.from || sp.to);
  const now = new Date();

  // list view grouping by PKT day
  const groups = new Map<string, typeof events>();
  for (const e of events) {
    const k = pktDateKey(e.startsAt);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }

  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  const monthLabel = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Events calendar</h1>
          <p className="mt-1 text-slate-400">Every society's events in one place. Times are Pakistan time.</p>
        </div>
        <div className="flex rounded-lg border border-navy-600 p-1 text-sm" role="group" aria-label="Calendar view">
          {(["list", "month"] as const).map((v) => (
            <Link key={v} href={href({ view: v })} aria-current={view === v ? "true" : undefined}
              className={`rounded-md px-3 py-1.5 font-medium ${view === v ? "bg-brand text-navy-950" : "text-slate-300 hover:bg-navy-800"}`}>
              {v === "list" ? "Agenda" : "Month"}
            </Link>
          ))}
        </div>
      </header>

      <form method="get" className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <input type="hidden" name="view" value={view} />
        {view === "month" && <input type="hidden" name="month" value={month} />}
        <div className="sm:col-span-2 lg:col-span-4">
          <label htmlFor="q" className="label">Search</label>
          <input id="q" name="q" defaultValue={sp.q} className="input" placeholder="Title, description or venue" />
        </div>
        <div>
          <label htmlFor="society" className="label">Society</label>
          <select id="society" name="society" defaultValue={sp.society ?? ""} className="input">
            <option value="">All societies</option>
            {societies.map((s) => <option key={s.id} value={s.id}>{s.shortName}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="category" className="label">Category</label>
          <select id="category" name="category" defaultValue={sp.category ?? ""} className="input">
            <option value="">All categories</option>
            {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{EVENT_CATEGORY_LABELS[c]}</option>)}
          </select>
        </div>
        {view === "list" && (
          <>
            <div>
              <label htmlFor="from" className="label">From date</label>
              <input id="from" name="from" type="date" defaultValue={sp.from} className="input" />
            </div>
            <div>
              <label htmlFor="to" className="label">To date</label>
              <input id="to" name="to" type="date" defaultValue={sp.to} className="input" />
            </div>
            <div>
              <label htmlFor="scope" className="label">Show</label>
              <select id="scope" name="scope" defaultValue={scope} className="input">
                <option value="upcoming">Upcoming</option>
                <option value="past">Past</option>
                <option value="all">All</option>
              </select>
            </div>
          </>
        )}
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
          <button type="submit" className="btn-primary">Apply filters</button>
          {hasFilters && <Link href={`/events?view=${view}`} className="btn-ghost">Clear</Link>}
        </div>
        {view === "list" && (sp.from || sp.to) && <p className="text-xs text-slate-400 sm:col-span-2 lg:col-span-4">Dates override the Upcoming, Past and All choice.</p>}
      </form>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1 lg:col-start-3 lg:row-start-1">
          <div className="lg:sticky lg:top-6">
            <EventAgentPanel suggestions={SUGGESTIONS} />
          </div>
        </div>

        <div className="min-w-0 lg:col-span-2 lg:col-start-1 lg:row-start-1">
          {view === "list" ? (
            events.length === 0 ? (
              <div className="card p-8 text-center">
                <p className="font-medium text-white">No events match these filters.</p>
                <p className="mt-1 text-sm text-slate-400">Try a different society or category, or show past events.</p>
              </div>
            ) : (
              <div className="space-y-6">
                {[...groups.entries()].map(([key, list]) => {
                  const d = new Date(`${key}T12:00:00+05:00`);
                  return (
                    <section key={key} className="flex gap-4" aria-label={key}>
                      <div className="w-14 shrink-0 text-center">
                        <p className="text-xs text-slate-400">{d.toLocaleDateString("en-GB", { weekday: "short", timeZone: PKT })}</p>
                        <p className="font-display text-2xl font-semibold text-white">{d.toLocaleDateString("en-GB", { day: "numeric", timeZone: PKT })}</p>
                        <p className="text-xs text-slate-400">{d.toLocaleDateString("en-GB", { month: "short", timeZone: PKT })}</p>
                      </div>
                      <ul className="min-w-0 flex-1 space-y-3">
                        {list.map((e) => (
                          <li key={e.id}>
                            <Link href={`/events/${e.id}`} className={`card block p-4 hover:border-brand/60 ${e.startsAt < now ? "opacity-75" : ""}`}>
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <p className="font-medium text-white">{e.title}</p>
                                <span className="rounded-full bg-brand/15 px-2.5 py-0.5 text-xs font-medium text-brand-light">
                                  {EVENT_CATEGORY_LABELS[e.category as EventCategory] ?? e.category}
                                </span>
                              </div>
                              <p className="mt-1 text-sm text-slate-400">{e.society.shortName}, {e.venue}</p>
                              <p className="mt-1 text-sm text-slate-300">{formatEventDate(e.startsAt)}</p>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </div>
            )
          ) : (
            <div>
              <div className="mb-3 flex items-center justify-between">
                <Link href={href({ month: prev })} className="btn-ghost px-3 py-1.5" aria-label="Previous month">Previous</Link>
                <h2 className="text-lg font-semibold">{monthLabel}</h2>
                <Link href={href({ month: next })} className="btn-ghost px-3 py-1.5" aria-label="Next month">Next</Link>
              </div>
              <div className="overflow-x-auto">
                <div className="grid min-w-[640px] grid-cols-7 gap-px overflow-hidden rounded-xl border border-navy-600/70 bg-navy-700">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                    <div key={d} className="bg-navy-800 px-2 py-1.5 text-center text-xs font-medium text-slate-400">{d}</div>
                  ))}
                  {Array.from({ length: offset }).map((_, i) => <div key={`b${i}`} className="min-h-24 bg-navy-900/60" />)}
                  {Array.from({ length: daysInMonth }).map((_, i) => {
                    const key = `${month}-${String(i + 1).padStart(2, "0")}`;
                    const dayEvents = groups.get(key) ?? [];
                    return (
                      <div key={key} className={`min-h-24 bg-navy-900 p-1.5 ${key === nowKey ? "ring-1 ring-inset ring-brand" : ""}`}>
                        <p className={`text-xs ${key === nowKey ? "font-semibold text-brand-light" : "text-slate-400"}`}>{i + 1}</p>
                        <ul className="mt-1 space-y-1">
                          {dayEvents.slice(0, 3).map((e) => (
                            <li key={e.id}>
                              <Link href={`/events/${e.id}`} title={e.title}
                                className="block truncate rounded bg-brand/15 px-1.5 py-0.5 text-[11px] text-brand-light hover:bg-brand/30">
                                {e.title}
                              </Link>
                            </li>
                          ))}
                          {dayEvents.length > 3 && <li className="px-1 text-[11px] text-slate-400">+{dayEvents.length - 3} more</li>}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
              {events.length === 0 && <p className="mt-3 text-sm text-slate-400">No events in {monthLabel} match these filters.</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
