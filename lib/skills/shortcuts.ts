/** Client-safe list of skill slash-commands (no file access). Keep in step with `shortcut:` in skills/<name>/SKILL.md. */
export const SKILL_SHORTCUTS: { command: string; skill: string; label: string; defaultMessage: string; roles: ("STUDENT" | "SOCIETY")[] }[] = [
  { command: "/digest", skill: "weekly-digest", label: "Weekly digest", defaultMessage: "Give me a digest of what's happening on campus this week", roles: ["STUDENT", "SOCIETY"] },
  { command: "/coach", skill: "budget-coach", label: "Budget coach", defaultMessage: "Coach me on my spending and budget", roles: ["STUDENT"] },
  { command: "/outing", skill: "outing-planner", label: "Outing planner", defaultMessage: "Plan a group dinner for 4 under 600 PKR each", roles: ["STUDENT"] },
  { command: "/ask", skill: "campus-qa", label: "Knowledge Q&A", defaultMessage: "How do I set my monthly budget?", roles: ["STUDENT", "SOCIETY"] },
  { command: "/announce", skill: "announcement-writer", label: "Announcement writer", defaultMessage: "Write an announcement for our next event", roles: ["SOCIETY"] },
];

/** Parses "/digest next week" into { skill, message }. Returns null when the text is not a known command. */
export function parseSlashCommand(text: string, role: "STUDENT" | "SOCIETY") {
  const m = /^\/([a-z]+)\b\s*(.*)$/is.exec(text.trim());
  if (!m) return null;
  const sc = SKILL_SHORTCUTS.find((s) => s.command === `/${m[1].toLowerCase()}` && s.roles.includes(role));
  if (!sc) return null;
  return { skill: sc.skill, message: m[2].trim() || sc.defaultMessage };
}
