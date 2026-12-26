"use client";

import { useFormState, useFormStatus } from "react-dom";
import { saveSocietyProfileAction, type FormState } from "@/app/actions/events";

function Save() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary">{pending ? "Saving..." : "Save profile"}</button>;
}

export default function SocietyProfileForm(props: { background: string; affiliation: string; flagships: string }) {
  const [state, action] = useFormState<FormState, FormData>(saveSocietyProfileAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="background" className="label">Background</label>
        <textarea id="background" name="background" required rows={5} defaultValue={props.background} className="input" />
        <p className="mt-1 text-xs text-slate-400">Students see this when they ask the assistant about your society.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="affiliation" className="label">Affiliation (optional)</label>
          <input id="affiliation" name="affiliation" defaultValue={props.affiliation} className="input" placeholder="e.g. IEEE" />
        </div>
        <div>
          <label htmlFor="flagships" className="label">Flagship initiatives</label>
          <input id="flagships" name="flagships" defaultValue={props.flagships} className="input" placeholder="Separate with commas" />
        </div>
      </div>
      {state?.error && <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{state.error}</p>}
      {state?.success && <p role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">{state.success}</p>}
      <Save />
    </form>
  );
}
