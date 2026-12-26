import type { Prisma } from "@prisma/client";
import { pktDayBound } from "@/lib/utils";

export type EventFilters = {
  q?: string;
  society?: string; // society id
  category?: string;
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  scope?: "upcoming" | "past" | "all";
};

/** Builds the Prisma filter used by the student calendar. Explicit dates override the scope. */
export function buildEventWhere(f: EventFilters, now = new Date()): Prisma.EventWhereInput {
  const where: Prisma.EventWhereInput = {};
  const q = f.q?.trim();
  if (q) where.OR = [{ title: { contains: q } }, { description: { contains: q } }, { venue: { contains: q } }];
  if (f.society) where.societyId = f.society;
  if (f.category) where.category = f.category;

  const from = pktDayBound(f.from, false);
  const to = pktDayBound(f.to, true);
  if (from || to) {
    where.startsAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
  } else if (f.scope === "past") {
    where.startsAt = { lt: now };
  } else if (f.scope !== "all") {
    where.startsAt = { gte: now };
  }
  return where;
}
