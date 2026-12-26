import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_COLORS, EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@/lib/constants";
import { formatPKR } from "@/lib/utils";

type Day = { key: string; total: number; byCategory: Record<ExpenseCategory, number> };

const compact = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : String(v));

/** Stacked daily spending bars, drawn as plain SVG. */
export function DailyBars({ days, todayKey }: { days: Day[]; todayKey: string }) {
  const W = 640, H = 240, L = 40, R = 8, T = 12, B = 28;
  const plotW = W - L - R, plotH = H - T - B;
  const rawMax = Math.max(...days.map((d) => d.total), 0);
  const step = rawMax > 3000 ? 1000 : 500;
  const max = Math.max(Math.ceil(rawMax / step) * step, step);
  const slot = plotW / days.length, barW = slot * 0.62;
  const y = (v: number) => T + plotH - (v / max) * plotH;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Daily spending for the last ${days.length} days. Highest day: ${formatPKR(rawMax)}.`}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} stroke="#243251" strokeWidth="1" />
            <text x={L - 6} y={y(max * f) + 4} textAnchor="end" fontSize="11" fill="#94A3B8">{compact(max * f)}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = L + i * slot + (slot - barW) / 2;
          let acc = 0;
          const isToday = d.key === todayKey;
          return (
            <g key={d.key}>
              <title>{`${d.key}: ${formatPKR(d.total)}`}</title>
              {EXPENSE_CATEGORIES.map((c) => {
                const v = d.byCategory[c];
                if (!v) return null;
                const top = y(acc + v), h = y(acc) - top;
                acc += v;
                return <rect key={c} x={x} y={top} width={barW} height={Math.max(h, 1)} fill={EXPENSE_CATEGORY_COLORS[c]} rx="1.5" />;
              })}
              <text x={x + barW / 2} y={H - 9} textAnchor="middle" fontSize="11" fill={isToday ? "#FF8533" : "#94A3B8"} fontWeight={isToday ? 700 : 400}>
                {Number(d.key.slice(8))}
              </text>
            </g>
          );
        })}
      </svg>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
        {EXPENSE_CATEGORIES.map((c) => (
          <li key={c} className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: EXPENSE_CATEGORY_COLORS[c] }} aria-hidden="true" />
            {EXPENSE_CATEGORY_LABELS[c]}
          </li>
        ))}
      </ul>
      <table className="sr-only">
        <caption>Daily spending, last {days.length} days</caption>
        <thead><tr><th>Date</th><th>Total</th></tr></thead>
        <tbody>{days.map((d) => <tr key={d.key}><td>{d.key}</td><td>{formatPKR(d.total)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
