import type { AgentId, Delegation } from "@/lib/agents/types";
import { Icon, type IconName } from "./Icon";

export const AGENT_META: Record<AgentId, { label: string; icon: IconName; color: string }> = {
  "societies-events": { label: "Societies & Events", icon: "calendar", color: "#7C9CFF" },
  "expense-tracking": { label: "Expense Tracking", icon: "wallet", color: "#FFB347" },
  "trip-dine": { label: "Trip & Dine", icon: "pin", color: "#4FD1C5" },
  "campus-knowledge": { label: "Campus Knowledge", icon: "book", color: "#C4A1FF" },
};

const STATUS = { running: "Working", done: "Done", error: "Problem" } as const;

/** Badge showing which sub-agent was called and whether it has finished. */
export function AgentBadge({ agent, status, title }: { agent: AgentId; status: Delegation["status"] | "queued"; title?: string }) {
  const m = AGENT_META[agent];
  return (
    <span title={title} className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
      style={{ borderColor: `${m.color}66`, background: `${m.color}1A`, color: m.color }}>
      <Icon name={m.icon} size={14} />
      {m.label}
      <span className="flex items-center gap-1 text-slate-300">
        {status === "running" && <span className="h-1.5 w-1.5 animate-pulse rounded-full motion-reduce:animate-none" style={{ background: m.color }} aria-hidden="true" />}
        {status === "queued" ? "Queued" : STATUS[status]}
      </span>
    </span>
  );
}
