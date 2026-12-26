import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@/lib/constants";
import { formatPKR, pktDateKey } from "@/lib/utils";

/**
 * Rule-based versions of the skills, used when no language model is available. They follow the same
 * format rules as the SKILL.md files (and read the same reference files), so the output looks the same
 * as in AI mode. Pure functions: the agents fetch the data and pass it in.
 */
const PKT = "Asia/Karachi";

// ----------------------------------------------------------------- weekly-digest

export type DigestEvent = { id: string; title: string; society: string; venue: string; category: string; startsAt: string; endsAt: string | null };

function dayLabel(key: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).formatToParts(new Date(`${key}T00:00:00Z`));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")}`;
}
const shortDay = (key: string) => dayLabel(key).split(" ").slice(1).join(" ");
const timeLabel = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", timeZone: PKT });

export function formatDigest(events: DigestEvent[], fromKey: string, toKey: string, now = new Date()): string {
  const head = `Campus digest (${shortDay(fromKey)} to ${shortDay(toKey)})`;
  if (!events.length) return `${head}\nNo events are scheduled in this window. Try a wider range, such as the next 30 days.`;

  const sorted = [...events].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const byDay = new Map<string, DigestEvent[]>();
  for (const e of sorted) {
    const key = pktDateKey(new Date(e.startsAt));
    byDay.set(key, [...(byDay.get(key) ?? []), e]);
  }

  const lines: string[] = [head];
  for (const [key, list] of byDay) {
    lines.push("", dayLabel(key));
    list.forEach((e, i) => {
      const start = Date.parse(e.startsAt);
      const clash = list.slice(0, i).find((o) => (o.endsAt ? Date.parse(o.endsAt) : Date.parse(o.startsAt) + 2 * 3600_000) > start);
      lines.push(`- ${timeLabel(new Date(e.startsAt))}  ${e.title} (${e.society}), ${e.venue}${clash ? ` (clashes with ${clash.title})` : ""}`);
    });
  }

  const big = sorted.find((e) => /competition|conference/i.test(e.category)) ?? sorted[0];
  const soon = sorted.find((e) => Date.parse(e.startsAt) - now.getTime() <= 24 * 3600_000 && Date.parse(e.startsAt) >= now.getTime());
  const heads = [`${big.title} is the biggest event in this window`, soon && soon.id !== big.id ? `${soon.title} starts within 24 hours` : soon ? "it starts within 24 hours" : ""].filter(Boolean);
  lines.push("", `Heads-up: ${heads.join(", and ")}.`);
  return lines.join("\n");
}

// ----------------------------------------------------------------- budget-coach

export type CoachInput = {
  total: number;
  byCategory: Record<ExpenseCategory, number>;
  budget: { monthlyBudget: number; spentThisMonth: number; remaining: number; percentUsed: number; daysLeft: number; status: string; dailyAllowance: number | null };
};

/** Reads "Label\n- tip\n- tip" blocks from the skill's references/saving-tips.md. */
export function tipsFromReference(reference: string, label: string): string[] {
  const lines = reference.split("\n").map((l) => l.trim());
  const start = lines.findIndex((l) => l.toLowerCase() === label.toLowerCase());
  if (start < 0) return [];
  const tips: string[] = [];
  for (const l of lines.slice(start + 1)) {
    if (l.startsWith("- ")) tips.push(l.slice(2));
    else if (l) break;
  }
  return tips;
}

export function formatCoach({ total, byCategory, budget }: CoachInput, reference: string): string {
  if (total <= 0) {
    return "There isn't enough spending logged in the last 30 days for me to coach you yet. Log a few expenses (try \"Log 350 PKR at Campus Cafe\") and ask again.";
  }
  const top = EXPENSE_CATEGORIES.reduce((a, c) => (byCategory[c] > byCategory[a] ? c : a), EXPENSE_CATEGORIES[0]);
  const share = Math.round((byCategory[top] / total) * 100);
  const label = EXPENSE_CATEGORY_LABELS[top];

  const standing =
    budget.status === "no_budget"
      ? `You have spent ${formatPKR(total)} in the last 30 days. You have no monthly budget yet, so set one on the Expenses page to get a daily allowance.`
      : budget.status === "over"
        ? `You are ${formatPKR(-budget.remaining)} over your ${formatPKR(budget.monthlyBudget)} budget this month. Let's focus on the next 7 days.`
        : `You have spent ${formatPKR(budget.spentThisMonth)} of ${formatPKR(budget.monthlyBudget)} (${budget.percentUsed}%) and have ${formatPKR(budget.remaining)} left, about ${formatPKR(budget.dailyAllowance ?? 0)} a day.`;

  const tips = tipsFromReference(reference, label).slice(0, 2);
  if (budget.dailyAllowance !== null && budget.status !== "over") tips.push(`Treat ${formatPKR(budget.dailyAllowance)} as your daily limit and check it before any paid meal.`);
  else tips.push("Log every purchase the same day so the picture stays honest.");

  return [
    standing,
    `${label} is your biggest category at ${share}% of the last 30 days.`,
    "",
    "Try this:",
    ...tips.slice(0, 3).map((t) => `- ${t}`),
    "",
    budget.status === "over" ? "One tight week can put you back on track. You've got this." : "You're already tracking, which is the hardest part. Keep it up.",
  ].join("\n");
}

// ----------------------------------------------------------------- announcement-writer

export type AnnouncementInput = { title: string; society: string; starts: string; venue: string; description: string };

export function formatAnnouncement(e: AnnouncementInput): string {
  const what = e.description.replace(/\s+/g, " ").split(/(?<=[.!?])\s/)[0]?.slice(0, 200) || "To be announced";
  return [
    `📣 ${e.title} is coming up!`,
    `When: ${e.starts || "To be announced"}`,
    `Where: ${e.venue || "To be announced"}`,
    `What: ${what}`,
    `See you there! ${e.society}`,
    "",
    "Want a different tone? Ask for a more formal or a more playful version.",
  ].join("\n");
}
