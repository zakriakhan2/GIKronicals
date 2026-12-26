"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { EVENT_CATEGORIES } from "@/lib/constants";
import { fromPktInput } from "@/lib/utils";

export type FormState = { error?: string; success?: string } | undefined;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

function refresh() {
  for (const p of ["/events", "/portal", "/dashboard"]) revalidatePath(p);
}

export async function saveEventAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser("SOCIETY");
  const society = user.society;
  if (!society) return { error: "Your account has no society profile." };

  const id = text(fd, "id");
  const title = text(fd, "title");
  const venue = text(fd, "venue");
  const category = text(fd, "category");
  const description = text(fd, "description");
  const startsAt = fromPktInput(text(fd, "startsAt"));
  const endsRaw = text(fd, "endsAt");
  const endsAt = endsRaw ? fromPktInput(endsRaw) : null;

  if (title.length < 3) return { error: "Give the event a title of at least 3 characters." };
  if (!startsAt) return { error: "Choose a start date and time." };
  if (endsRaw && !endsAt) return { error: "The end date and time isn't valid." };
  if (endsAt && endsAt < startsAt) return { error: "The event can't end before it starts." };
  if (venue.length < 2) return { error: "Enter the venue." };
  if (!(EVENT_CATEGORIES as readonly string[]).includes(category)) return { error: "Choose a category." };
  if (description.length < 10) return { error: "Describe the event in at least 10 characters so students know what it is." };

  // Past editions arrive as a JSON string built by the form. Drop blank rows and validate the rest.
  let past: { year: number; when: string; summary: string }[] = [];
  try {
    const raw = JSON.parse(text(fd, "pastEditions") || "[]");
    if (Array.isArray(raw)) {
      past = raw
        .map((p) => ({ year: Number(p?.year), when: String(p?.when ?? "").trim(), summary: String(p?.summary ?? "").trim() }))
        .filter((p) => p.when || p.summary);
    }
  } catch {
    return { error: "Past editions couldn't be read. Reload the page and try again." };
  }
  for (const p of past) {
    if (!Number.isInteger(p.year) || p.year < 1990 || p.year > 2100) return { error: "Each past edition needs a year between 1990 and 2100." };
    if (!p.when || !p.summary) return { error: "Each past edition needs both dates and a summary." };
  }

  const data = {
    title, venue, category, description, startsAt, endsAt,
    pastEditions: JSON.stringify(past),
    societyBackground: society.background,
  };

  if (id) {
    const existing = await prisma.event.findUnique({ where: { id } });
    if (!existing || existing.societyId !== society.id) return { error: "You can only edit your own society's events." };
    await prisma.event.update({ where: { id }, data });
  } else {
    await prisma.event.create({ data: { ...data, societyId: society.id } });
  }
  refresh();
  redirect("/portal");
}

export async function deleteEventAction(fd: FormData): Promise<void> {
  const user = await requireUser("SOCIETY");
  const id = text(fd, "id");
  const event = id ? await prisma.event.findUnique({ where: { id } }) : null;
  if (event && user.society && event.societyId === user.society.id) {
    await prisma.event.delete({ where: { id } });
    refresh();
  }
  redirect("/portal");
}

export async function saveSocietyProfileAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser("SOCIETY");
  const society = user.society;
  if (!society) return { error: "Your account has no society profile." };

  const background = text(fd, "background");
  const affiliation = text(fd, "affiliation");
  const flagships = text(fd, "flagships");
  if (background.length < 20) return { error: "Write at least 20 characters about your society so the assistant can describe it." };

  await prisma.$transaction([
    prisma.society.update({ where: { id: society.id }, data: { background, affiliation: affiliation || null, flagships } }),
    prisma.event.updateMany({ where: { societyId: society.id }, data: { societyBackground: background } }),
  ]);
  refresh();
  return { success: "Profile saved. The events assistant will use it from now on." };
}
