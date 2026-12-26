"use client";

import Link from "next/link";
import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { saveEventAction, type FormState } from "@/app/actions/events";
import { EVENT_CATEGORIES, EVENT_CATEGORY_LABELS, type PastEdition } from "@/lib/constants";

export type EventFormValues = {
  id?: string; title: string; startsAt: string; endsAt: string; venue: string; category: string;
  description: string; pastEditions: PastEdition[];
};

function Save({ editing }: { editing: boolean }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary">{pending ? "Saving..." : editing ? "Save changes" : "Publish event"}</button>;
}

export default function EventForm({ initial }: { initial: EventFormValues }) {
  const [state, action] = useFormState<FormState, FormData>(saveEventAction, undefined);
  const [past, setPast] = useState<{ year: string; when: string; summary: string }[]>(
    initial.pastEditions.map((p) => ({ year: String(p.year), when: p.when, summary: p.summary })),
  );
  const update = (i: number, key: "year" | "when" | "summary", value: string) =>
    setPast((rows) => rows.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)));

  return (
    <form action={action} className="space-y-6">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="pastEditions" value={JSON.stringify(past)} />

      <div className="card space-y-4 p-5">
        <div>
          <label htmlFor="title" className="label">Event title</label>
          <input id="title" name="title" required defaultValue={initial.title} className="input" placeholder="e.g. Intra-GIK Coding Contest" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="startsAt" className="label">Starts (Pakistan time)</label>
            <input id="startsAt" name="startsAt" type="datetime-local" required defaultValue={initial.startsAt} className="input" />
          </div>
          <div>
            <label htmlFor="endsAt" className="label">Ends (optional)</label>
            <input id="endsAt" name="endsAt" type="datetime-local" defaultValue={initial.endsAt} className="input" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="venue" className="label">Venue</label>
            <input id="venue" name="venue" required defaultValue={initial.venue} className="input" placeholder="e.g. Main Auditorium" />
          </div>
          <div>
            <label htmlFor="category" className="label">Category</label>
            <select id="category" name="category" defaultValue={initial.category} className="input">
              {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{EVENT_CATEGORY_LABELS[c]}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="description" className="label">What is this event about?</label>
          <textarea id="description" name="description" required rows={4} defaultValue={initial.description} className="input"
            placeholder="Who it's for, what happens, and anything students should bring." />
        </div>
      </div>

      <div className="card space-y-4 p-5">
        <div>
          <h2 className="text-base font-semibold">Past editions</h2>
          <p className="mt-1 text-sm text-slate-400">Optional. Students can ask the assistant how earlier editions went, and it only uses what you write here.</p>
        </div>
        {past.map((p, i) => (
          <div key={i} className="grid gap-3 rounded-lg border border-navy-700 p-3 sm:grid-cols-[6rem_1fr]">
            <div>
              <label htmlFor={`year-${i}`} className="label">Year</label>
              <input id={`year-${i}`} inputMode="numeric" value={p.year} onChange={(e) => update(i, "year", e.target.value)} className="input" placeholder="2025" />
            </div>
            <div>
              <label htmlFor={`when-${i}`} className="label">Dates</label>
              <input id={`when-${i}`} value={p.when} onChange={(e) => update(i, "when", e.target.value)} className="input" placeholder="e.g. Jan 24-26, 2025" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`summary-${i}`} className="label">How it went</label>
              <textarea id={`summary-${i}`} rows={2} value={p.summary} onChange={(e) => update(i, "summary", e.target.value)} className="input"
                placeholder="Turnout, highlights, winners, format changes." />
            </div>
            <div className="sm:col-span-2">
              <button type="button" onClick={() => setPast((rows) => rows.filter((_, idx) => idx !== i))} className="text-sm text-red-300 hover:underline">
                Remove this edition
              </button>
            </div>
          </div>
        ))}
        <button type="button" className="btn-ghost" onClick={() => setPast((rows) => [...rows, { year: String(new Date().getFullYear() - 1), when: "", summary: "" }])}>
          Add a past edition
        </button>
      </div>

      {state?.error && (
        <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{state.error}</p>
      )}
      <div className="flex items-center gap-3">
        <Save editing={!!initial.id} />
        <Link href="/portal" className="btn-ghost">Cancel</Link>
      </div>
    </form>
  );
}
