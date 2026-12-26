"use client";

import { useEffect, useRef, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { logExpenseAction, type ExpenseFormState } from "@/app/actions/expenses";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_COLORS, EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@/lib/constants";

const PRESETS = [100, 200, 350, 500, 1000];

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary">{pending ? "Saving..." : "Log expense"}</button>;
}

export default function QuickLog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action] = useFormState<ExpenseFormState, FormData>(logExpenseAction, undefined);
  const [category, setCategory] = useState<ExpenseCategory>("CAMPUS_CAFE");
  const [amount, setAmount] = useState("");

  useEffect(() => {
    if (state?.success) {
      dialog.current?.close();
      setAmount("");
    }
  }, [state]);

  const open = (c: ExpenseCategory) => { setCategory(c); dialog.current?.showModal(); };

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {EXPENSE_CATEGORIES.map((c) => (
          <button key={c} type="button" onClick={() => open(c)}
            className="card flex items-center gap-3 p-4 text-left transition-colors hover:border-brand/60">
            <span className="h-8 w-1.5 rounded-full" style={{ background: EXPENSE_CATEGORY_COLORS[c] }} aria-hidden="true" />
            <span>
              <span className="block text-sm font-medium text-white">{EXPENSE_CATEGORY_LABELS[c]}</span>
              <span className="block text-xs text-slate-400">Quick log</span>
            </span>
          </button>
        ))}
      </div>
      {state?.success && <p role="status" className="mt-3 text-sm text-emerald-300">{state.success}</p>}

      <dialog ref={dialog} aria-labelledby="quicklog-title"
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="w-[calc(100%-2rem)] max-w-md rounded-xl border border-navy-600 bg-navy-900 p-0 text-slate-200 backdrop:bg-black/60">
        <form action={action} className="space-y-5 p-6">
          <h2 id="quicklog-title" className="text-lg font-semibold">Log an expense</h2>
          <input type="hidden" name="category" value={category} />

          <fieldset>
            <legend className="label">Category</legend>
            <div className="grid grid-cols-2 gap-2">
              {EXPENSE_CATEGORIES.map((c) => (
                <button key={c} type="button" onClick={() => setCategory(c)} aria-pressed={category === c}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium ${category === c ? "border-brand bg-brand/15 text-brand-light" : "border-navy-600 text-slate-300 hover:bg-navy-800"}`}>
                  {EXPENSE_CATEGORY_LABELS[c]}
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="ql-amount" className="label">Amount (PKR)</label>
            <input id="ql-amount" name="amount" type="number" inputMode="numeric" min={1} required value={amount}
              onChange={(e) => setAmount(e.target.value)} className="input" placeholder="e.g. 350" />
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button key={p} type="button" onClick={() => setAmount(String(p))}
                  className="rounded-full border border-navy-600 px-3 py-1 text-xs text-slate-200 hover:bg-navy-800">{p}</button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="ql-note" className="label">Note (optional)</label>
            <input id="ql-note" name="note" maxLength={120} className="input" placeholder="e.g. Coffee and fries" />
          </div>

          {state?.error && <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{state.error}</p>}

          <div className="flex gap-3">
            <Submit />
            <button type="button" className="btn-ghost" onClick={() => dialog.current?.close()}>Cancel</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
