"use client";

import { useFormState, useFormStatus } from "react-dom";
import { setBudgetAction, type ExpenseFormState } from "@/app/actions/expenses";

function Save() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-ghost shrink-0">{pending ? "Saving..." : "Save"}</button>;
}

export default function BudgetForm({ current }: { current: number }) {
  const [state, action] = useFormState<ExpenseFormState, FormData>(setBudgetAction, undefined);
  return (
    <form action={action}>
      <label htmlFor="monthlyBudget" className="label">Monthly budget (PKR)</label>
      <div className="flex gap-2">
        <input id="monthlyBudget" name="monthlyBudget" type="number" inputMode="numeric" min={0} defaultValue={current} className="input" />
        <Save />
      </div>
      {state?.error && <p role="alert" className="mt-2 text-sm text-red-300">{state.error}</p>}
      {state?.success && <p role="status" className="mt-2 text-sm text-emerald-300">{state.success}</p>}
    </form>
  );
}
