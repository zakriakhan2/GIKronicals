"use client";

import { deleteExpenseAction } from "@/app/actions/expenses";

export default function DeleteExpenseButton({ id, label }: { id: string; label: string }) {
  return (
    <form action={deleteExpenseAction} onSubmit={(e) => { if (!window.confirm(`Delete ${label}?`)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="text-xs text-red-300 hover:underline" aria-label={`Delete ${label}`}>Delete</button>
    </form>
  );
}
