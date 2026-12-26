import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { EVENT_CATEGORY_LABELS, type EventCategory } from "@/lib/constants";
import { formatEventFull, parsePastEditions } from "@/lib/utils";
import EventAgentPanel from "@/components/EventAgentPanel";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const e = await prisma.event.findUnique({ where: { id: params.id }, select: { title: true } });
  return { title: e?.title ?? "Event" };
}

const SUGGESTIONS = [
  "Which society is hosting this?",
  "What is this event about?",
  "How did past editions go?",
  "Tell me about the organizing society",
];

export default async function EventPage({ params }: { params: { id: string } }) {
  const user = await requireUser();
  const event = await prisma.event.findUnique({ where: { id: params.id }, include: { society: true } });
  if (!event) notFound();

  const past = parsePastEditions(event.pastEditions);
  const isOwner = user.society?.id === event.societyId;
  const flagships = event.society.flagships ? event.society.flagships.split(",").map((f) => f.trim()).filter(Boolean) : [];

  return (
    <div className="space-y-6">
      <Link href="/events" className="text-sm text-brand-light hover:underline">Back to the calendar</Link>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <header>
            <span className="rounded-full bg-brand/15 px-2.5 py-1 text-xs font-medium text-brand-light">
              {EVENT_CATEGORY_LABELS[event.category as EventCategory] ?? event.category}
            </span>
            <h1 className="mt-3 text-3xl font-semibold">{event.title}</h1>
            <p className="mt-1 text-slate-400">Hosted by {event.society.name}</p>
            {isOwner && <Link href={`/portal/${event.id}/edit`} className="btn-ghost mt-4">Edit this event</Link>}
          </header>

          <section className="card p-5" aria-labelledby="details">
            <h2 id="details" className="text-base font-semibold">Details</h2>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-400">Starts</dt><dd className="text-white">{formatEventFull(event.startsAt)}</dd></div>
              {event.endsAt && <div><dt className="text-slate-400">Ends</dt><dd className="text-white">{formatEventFull(event.endsAt)}</dd></div>}
              <div><dt className="text-slate-400">Venue</dt><dd className="text-white">{event.venue}</dd></div>
            </dl>
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-300">{event.description}</p>
          </section>

          <section className="card p-5" aria-labelledby="past">
            <h2 id="past" className="text-base font-semibold">Past editions</h2>
            {past.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">No past editions have been recorded for this event.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {past.map((p, i) => (
                  <li key={i} className="border-l-2 border-brand pl-3">
                    <p className="text-sm font-medium text-white">{p.when}</p>
                    <p className="text-sm text-slate-300">{p.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-5" aria-labelledby="society">
            <h2 id="society" className="text-base font-semibold">About {event.society.shortName}</h2>
            {event.society.affiliation && <p className="mt-1 text-sm text-slate-400">Affiliated with {event.society.affiliation}</p>}
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{event.society.background}</p>
            {flagships.length > 0 && (
              <p className="mt-3 text-sm text-slate-300"><span className="text-slate-400">Flagships: </span>{flagships.join(", ")}</p>
            )}
            <Link href={`/events?society=${event.society.id}&scope=all`} className="mt-3 inline-block text-sm text-brand-light hover:underline">
              See all events from {event.society.shortName}
            </Link>
          </section>
        </div>

        <div className="lg:col-span-2">
          <div className="lg:sticky lg:top-6">
            <EventAgentPanel eventId={event.id} suggestions={SUGGESTIONS} heading="Ask about this event" />
          </div>
        </div>
      </div>
    </div>
  );
}
