import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parsePastEditions, toPktInput } from "@/lib/utils";
import EventForm from "@/components/EventForm";

export const metadata: Metadata = { title: "Edit event" };
export const dynamic = "force-dynamic";

export default async function EditEventPage({ params }: { params: { id: string } }) {
  const user = await requireUser("SOCIETY");
  const event = await prisma.event.findUnique({ where: { id: params.id } });
  if (!event || event.societyId !== user.society?.id) notFound();

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">Edit event</h1>
      <EventForm
        initial={{
          id: event.id, title: event.title, startsAt: toPktInput(event.startsAt),
          endsAt: event.endsAt ? toPktInput(event.endsAt) : "", venue: event.venue, category: event.category,
          description: event.description, pastEditions: parsePastEditions(event.pastEditions),
        }}
      />
    </div>
  );
}
