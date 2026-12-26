import { ICONS, type IconName } from "./Icon";

const NODES: { id: string; x: number; y: number; label: string; icon: IconName }[] = [
  { id: "societies-events", x: 72, y: 62, label: "Societies & Events", icon: "calendar" },
  { id: "campus-knowledge", x: 348, y: 62, label: "Campus Knowledge", icon: "book" },
  { id: "expense-tracking", x: 72, y: 262, label: "Expense Tracker", icon: "wallet" },
  { id: "trip-dine", x: 348, y: 262, label: "Trip & Dine Planner", icon: "pin" },
];
const HUB = { x: 210, y: 157 };

function Glyph({ name, x, y, size, color }: { name: IconName; x: number; y: number; size: number; color: string }) {
  const s = size / 24;
  return (
    <g transform={`translate(${x - size / 2} ${y - size / 2}) scale(${s})`} fill="none" stroke={color}
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </g>
  );
}

/** Edge point on a circle of radius r around (cx, cy), facing (tx, ty). */
function edge(cx: number, cy: number, tx: number, ty: number, r: number) {
  const dx = tx - cx, dy = ty - cy, len = Math.hypot(dx, dy) || 1;
  return `${Math.round(cx + (dx / len) * r)} ${Math.round(cy + (dy / len) * r)}`;
}

/** Hub-and-spoke diagram of the multi-agent design: one coordinator, four sub-agents. */
export function AgentHub({ className, active = [], recent = [] }: { className?: string; active?: string[]; recent?: string[] }) {
  return (
    <svg viewBox="0 0 420 330" className={className} role="img"
      aria-label="Main coordinating agent connected to the Societies and Events, Campus Knowledge, Expense Tracker, and Trip and Dine Planner agents">
      <g stroke="#FF6B00" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.9">
        {NODES.map((n) => (
          <path key={n.id} className="flow" d={`M${edge(HUB.x, HUB.y, n.x, n.y, 38)}L${edge(n.x, n.y, HUB.x, HUB.y, 34)}`} />
        ))}
      </g>
      <circle cx={HUB.x} cy={HUB.y} r="44" fill="#FF6B00" opacity="0.12" />
      <circle cx={HUB.x} cy={HUB.y} r="34" fill="#FF6B00" />
      <Glyph name="spark" x={HUB.x} y={HUB.y} size={32} color="#0B132B" />
      <text x={HUB.x} y={HUB.y + 62} textAnchor="middle" fill="#E2E8F0" fontSize="13" fontWeight="600">Main agent</text>
      {NODES.map((n) => (
        <g key={n.label}>
          <circle cx={n.x} cy={n.y} r="30"
            fill={active.includes(n.id) ? "#6B3410" : "#1A2540"} stroke={active.includes(n.id) || recent.includes(n.id) ? "#FF6B00" : "#FF8533"}
            strokeWidth={active.includes(n.id) ? 4 : 2}
            className={active.includes(n.id) ? "animate-pulse motion-reduce:animate-none" : undefined} />
          <Glyph name={n.icon} x={n.x} y={n.y} size={26} color="#FF8533" />
          <text x={n.x} y={n.y < HUB.y ? n.y - 40 : n.y + 50} textAnchor="middle" fill="#CBD5E1" fontSize="13">{n.label}</text>
        </g>
      ))}
    </svg>
  );
}
