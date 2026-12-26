"use client";

import Link from "next/link";
import { useFormState, useFormStatus } from "react-dom";
import { logOutingAction, type LogOutingState } from "@/app/actions/planner";
import { formatPKR } from "@/lib/utils";

function Submit({ amount }: { amount: number }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary px-3 py-2 text-xs">
      {pending ? "Logging..." : `Log this outing (${formatPKR(amount)})`}
    </button>
  );
}

export default function LogOutingButton({ placeId, amount }: { placeId: string; amount: number }) {
  const [state, action] = useFormState<LogOutingState, FormData>(logOutingAction, undefined);
  if (state?.success) {
    return (
      <p role="status" className="text-xs text-emerald-300">
        {state.success}{" "}
        <Link href="/expenses" className="underline">View expenses</Link>
      </p>
    );
  }
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="placeId" value={placeId} />
      <Submit amount={amount} />
      {state?.error && <p role="alert" className="text-xs text-red-300">{state.error}</p>}
    </form>
  );
}
