"use client";

import { deleteEventAction } from "@/app/actions/events";

export default function DeleteEventButton({ id, title }: { id: string; title: string }) {
  return (
    <form action={deleteEventAction}
      onSubmit={(e) => { if (!window.confirm(`Delete "${title}"? This can't be undone.`)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="text-sm text-red-300 hover:underline">Delete</button>
    </form>
  );
}
