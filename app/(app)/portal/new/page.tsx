import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import EventForm from "@/components/EventForm";

export const metadata: Metadata = { title: "Post an event" };

export default async function NewEventPage() {
  await requireUser("SOCIETY");
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">Post a new event</h1>
      <EventForm initial={{ title: "", startsAt: "", endsAt: "", venue: "", category: "TECHNICAL", description: "", pastEditions: [] }} />
    </div>
  );
}
