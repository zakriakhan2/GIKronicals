import type { Event, Prisma, Society } from "@prisma/client";
import { prisma } from "@/lib/db";
import { EVENT_CATEGORIES, EVENT_CATEGORY_LABELS, SOCIETY_CATEGORY_LABELS, type EventCategory, type SocietyCategory } from "@/lib/constants";
import { formatEventFull, parsePastEditions, pktDayBound } from "@/lib/utils";

type EventWithSociety = Event & { society: Society };

const eventLine = (e: EventWithSociety) => ({
  id: e.id,
  title: e.title,
  society: e.society.shortName,
  starts: formatEventFull(e.startsAt),
  startsAt: e.startsAt.toISOString(),
  endsAt: e.endsAt ? e.endsAt.toISOString() : null,
  venue: e.venue,
  category: EVENT_CATEGORY_LABELS[e.category as EventCategory] ?? e.category,
});

export async function findSociety(text: string): Promise<Society | null> {
  const needle = text.trim().toLowerCase();
  if (!needle) return null;
  const all = await prisma.society.findMany();
  return (
    all.find((s) => s.shortName.toLowerCase() === needle || s.name.toLowerCase() === needle) ??
    all.find((s) => s.name.toLowerCase().includes(needle) || s.shortName.toLowerCase().includes(needle)) ??
    null
  );
}

export async function searchEvents(args: {
  query?: string; society?: string; category?: string; date_from?: string; date_to?: string;
  when?: "upcoming" | "past" | "all"; limit?: number;
}) {
  const where: Prisma.EventWhereInput = {};
  if (args.query) where.OR = [{ title: { contains: args.query } }, { description: { contains: args.query } }];
  if (args.society) {
    const s = await findSociety(args.society);
    if (!s) return { events: [], note: `No society matching "${args.society}".` };
    where.societyId = s.id;
  }
  if (args.category && (EVENT_CATEGORIES as readonly string[]).includes(args.category.toUpperCase())) {
    where.category = args.category.toUpperCase();
  }
  const from = pktDayBound(args.date_from, false);
  const to = pktDayBound(args.date_to, true);
  const now = new Date();
  if (from || to) where.startsAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
  else if (args.when === "past") where.startsAt = { lt: now };
  else if (args.when !== "all") where.startsAt = { gte: now };

  const events = await prisma.event.findMany({
    where, include: { society: true }, orderBy: { startsAt: args.when === "past" ? "desc" : "asc" },
    take: Math.min(Math.max(args.limit ?? 10, 1), 20),
  });
  return { events: events.map(eventLine) };
}

export async function getEventDetails(args: { event_id?: string; title?: string }) {
  let event: EventWithSociety | null = null;
  if (args.event_id) event = await prisma.event.findUnique({ where: { id: args.event_id }, include: { society: true } });
  if (!event && args.title) {
    event = await prisma.event.findFirst({ where: { title: { contains: args.title } }, include: { society: true }, orderBy: { startsAt: "desc" } });
  }
  if (!event) return { error: "No matching event found." };
  const past = parsePastEditions(event.pastEditions);
  return {
    ...eventLine(event),
    ends: event.endsAt ? formatEventFull(event.endsAt) : null,
    description: event.description,
    pastEditions: past.length ? past : "No past editions are recorded for this event.",
    society: {
      name: event.society.name, shortName: event.society.shortName, affiliation: event.society.affiliation,
      background: event.society.background,
    },
  };
}

export async function getSocietyProfile(args: { society: string }) {
  const s = await findSociety(args.society);
  if (!s) return { error: `No society matching "${args.society}".` };
  const upcoming = await prisma.event.findMany({
    where: { societyId: s.id, startsAt: { gte: new Date() } }, include: { society: true }, orderBy: { startsAt: "asc" }, take: 6,
  });
  return {
    id: s.id, name: s.name, shortName: s.shortName,
    type: SOCIETY_CATEGORY_LABELS[s.category as SocietyCategory] ?? s.category,
    affiliation: s.affiliation, background: s.background,
    flagships: s.flagships ? s.flagships.split(",").map((x) => x.trim()) : [],
    upcomingEvents: upcoming.map(eventLine),
  };
}

// ---- Tool definitions handed to Claude ----
export const EVENT_TOOLS = [
  {
    name: "search_events",
    description: "List campus events. Filter by keyword, society (name or short name), category, date range (YYYY-MM-DD) or whether they are upcoming or past.",
    input_schema: {
      type: "object" as const,
      properties: {
        query: { type: "string", description: "Keyword in the title or description" },
        society: { type: "string", description: "Society name or short name, e.g. ACM" },
        category: { type: "string", enum: [...EVENT_CATEGORIES] },
        date_from: { type: "string", description: "YYYY-MM-DD" },
        date_to: { type: "string", description: "YYYY-MM-DD" },
        when: { type: "string", enum: ["upcoming", "past", "all"], description: "Defaults to upcoming" },
        limit: { type: "integer" },
      },
    },
  },
  {
    name: "get_event_details",
    description: "Full details of one event: description, date, venue, organizing society, society background and past editions.",
    input_schema: {
      type: "object" as const,
      properties: { event_id: { type: "string" }, title: { type: "string", description: "Event title if the id is unknown" } },
    },
  },
  {
    name: "get_society_profile",
    description: "Background, affiliation, flagship initiatives and upcoming events of a society.",
    input_schema: {
      type: "object" as const,
      properties: { society: { type: "string", description: "Society name or short name" } },
      required: ["society"],
    },
  },
];

export async function executeEventTool(name: string, input: unknown): Promise<unknown> {
  const a = (input ?? {}) as Record<string, string>;
  try {
    if (name === "search_events") return await searchEvents(a as Parameters<typeof searchEvents>[0]);
    if (name === "get_event_details") return await getEventDetails({ event_id: a.event_id, title: a.title });
    if (name === "get_society_profile") return await getSocietyProfile({ society: a.society ?? "" });
    return { error: `Unknown tool ${name}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Tool failed" };
  }
}
