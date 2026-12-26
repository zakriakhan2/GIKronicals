"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { categoryForPlace, createExpense, getBudgetStatus } from "@/lib/services/expense-service";
import { EXPENSE_CATEGORY_LABELS } from "@/lib/constants";
import { formatPKR } from "@/lib/utils";

export type LogOutingState = { error?: string; success?: string } | undefined;

/** One-click "Log this outing": records the student's own per-person share as an expense. */
export async function logOutingAction(_prev: LogOutingState, fd: FormData): Promise<LogOutingState> {
  const user = await requireUser("STUDENT");
  const placeId = String(fd.get("placeId") ?? "");
  const place = placeId ? await prisma.place.findUnique({ where: { id: placeId } }) : null;
  if (!place) return { error: "That place no longer exists." };

  const category = categoryForPlace(place);
  try {
    await createExpense(user.id, {
      amount: place.avgCost, category, note: `Outing: ${place.name}`, placeName: place.name,
    });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't log that outing." };
  }
  for (const p of ["/expenses", "/dashboard", "/planner"]) revalidatePath(p);

  const b = await getBudgetStatus(user.id);
  const tail = b.status === "no_budget" ? "" : b.remaining >= 0 ? ` ${formatPKR(b.remaining)} left this month.` : ` You are now ${formatPKR(-b.remaining)} over budget.`;
  return { success: `Logged ${formatPKR(place.avgCost)} for ${place.name} under ${EXPENSE_CATEGORY_LABELS[category]}.${tail}` };
}
