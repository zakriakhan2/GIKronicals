import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatEventDate } from "@/lib/utils";
import SocietyProfileForm from "@/components/SocietyProfileForm";
import DeleteEventButton from "@/components/DeleteEventButton";

export const metadata: Metadata = { title: "Society portal" };
export const dynamic = "force-dynamic";

export default async function PortalPage() {
  const user = await requireUser("SOCIETY");
  const society = user.society;
  if (!society) return <p className="text-slate-300">Your account has no society profile.</p>;

  const events = await prisma.event.findMany({ where: { societyId: society.id }, orderBy: { startsAt: "desc" } });
  const now = new Date();

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Society portal</h1>
          <p className="mt-1 text-slate-400">Manage events and the profile students see for {society.name}.</p>
        </div>
        <Link href="/portal/new" className="btn-primary">Post a new event</Link>
      </header>

      <section aria-labelledby="events-h" className="card p-5">
        <h2 id="events-h" className="text-base font-semibold">Your events</h2>
        {events.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">You haven't posted any events yet. Post your first one so students can find it on the calendar.</p>
        ) : (
          <ul className="mt-2 divide-y divide-navy-700">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link href={`/events/${e.id}`} className="font-medium text-white hover:text-brand-light">{e.title}</Link>
                  <p className="text-sm text-slate-400">
                    {formatEventDate(e.startsAt)}, {e.venue}
                    {e.startsAt < now && <span className="ml-2 rounded-full bg-navy-800 px-2 py-0.5 text-xs">Past</span>}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <Link href={`/portal/${e.id}/edit`} className="text-sm text-brand-light hover:underline">Edit</Link>
                  <DeleteEventButton id={e.id} title={e.title} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="profile-h" className="card p-5">
        <h2 id="profile-h" className="mb-4 text-base font-semibold">Society profile</h2>
        <SocietyProfileForm background={society.background} affiliation={society.affiliation ?? ""} flagships={society.flagships} />
      </section>
    </div>
  );
}
