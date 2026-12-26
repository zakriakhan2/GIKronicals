import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_COLORS, EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@/lib/constants";
import { formatPKR } from "@/lib/utils";

/** Donut chart with a legend that carries the same numbers as text. */
export function CategoryDonut({ byCategory, total }: { byCategory: Record<ExpenseCategory, number>; total: number }) {
  const R = 52, C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg viewBox="0 0 140 140" className="h-36 w-36 shrink-0 -rotate-90" role="img" aria-label={`Spending by category, total ${formatPKR(total)}`}>
        <circle cx="70" cy="70" r={R} fill="none" stroke="#1A2540" strokeWidth="18" />
        {total > 0 && EXPENSE_CATEGORIES.map((c) => {
          const len = (byCategory[c] / total) * C;
          if (!len) return null;
          const el = (
            <circle key={c} cx="70" cy="70" r={R} fill="none" stroke={EXPENSE_CATEGORY_COLORS[c]} strokeWidth="18"
              strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} />
          );
          offset += len;
          return el;
        })}
      </svg>
      <ul className="min-w-0 flex-1 space-y-2.5">
        {EXPENSE_CATEGORIES.map((c) => (
          <li key={c} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 text-slate-300">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: EXPENSE_CATEGORY_COLORS[c] }} aria-hidden="true" />
              {EXPENSE_CATEGORY_LABELS[c]}
            </span>
            <span className="text-white">
              {formatPKR(byCategory[c])}
              <span className="ml-2 text-xs text-slate-400">{total ? Math.round((byCategory[c] / total) * 100) : 0}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
