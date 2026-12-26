export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatPKR(amount: number): string {
  return `PKR ${Math.round(amount).toLocaleString("en-US")}`;
}

const PKT = "Asia/Karachi";

export function formatEventDate(date: Date): string {
  return date.toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: PKT,
  });
}

export function formatShortDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: PKT });
}

export function parsePastEditions(json: string): { year: number; when: string; summary: string }[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// ---- Pakistan Standard Time helpers (all campus times are PKT, UTC+5) ----

/** "2026-11-14" for the PKT calendar day of a date. */
export function pktDateKey(date: Date): string {
  return date.toLocaleDateString("en-CA", { timeZone: PKT });
}

/** Full readable date and time with the year, e.g. "Sat, 14 Nov 2026, 3:00 pm". */
export function formatEventFull(date: Date): string {
  return date.toLocaleString("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
    hour: "numeric", minute: "2-digit", timeZone: PKT,
  });
}

/** Date to the "YYYY-MM-DDTHH:mm" string a datetime-local input expects, in PKT. */
export function toPktInput(date: Date): string {
  return date.toLocaleString("sv-SE", { timeZone: PKT }).replace(" ", "T").slice(0, 16);
}

/** "YYYY-MM-DDTHH:mm" (entered as PKT) to a Date, or null when invalid. */
export function fromPktInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00+05:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Start or end of a PKT calendar day given "YYYY-MM-DD", or null when invalid. */
export function pktDayBound(value: string | undefined, end: boolean): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T${end ? "23:59:59" : "00:00:00"}+05:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Adds days to a "YYYY-MM-DD" key and returns a new key. */
export function addDaysKey(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}
