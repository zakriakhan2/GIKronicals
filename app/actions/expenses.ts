"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { createExpense } from "@/lib/services/expense-service";
import { EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@/lib/constants";
import { formatPKR } from "@/lib/utils";

export type ExpenseFormState = { error?: string; success?: string } | undefined;

const refresh = () => ["/expenses", "/dashboard"].forEach((p) => revalidatePath(p));

export async function logExpenseAction(_prev: ExpenseFormState, fd: FormData): Promise<ExpenseFormState> {
  const user = await requireUser("STUDENT");
  const amount = Number(String(fd.get("amount") ?? "").replace(/,/g, ""));
  const category = String(fd.get("category") ?? "");
  const note = String(fd.get("note") ?? "").trim();
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Enter an amount greater than zero." };
  try {
    await createExpense(user.id, { amount, category, note });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't save that expense." };
  }
  refresh();
  return { success: `Logged ${formatPKR(amount)} under ${EXPENSE_CATEGORY_LABELS[category as ExpenseCategory]}.` };
}

export async function deleteExpenseAction(fd: FormData): Promise<void> {
  const user = await requireUser("STUDENT");
  const id = String(fd.get("id") ?? "");
  if (id) await prisma.expense.deleteMany({ where: { id, userId: user.id } });
  refresh();
}

export async function setBudgetAction(_prev: ExpenseFormState, fd: FormData): Promise<ExpenseFormState> {
  const user = await requireUser("STUDENT");
  const value = Number(String(fd.get("monthlyBudget") ?? "").replace(/,/g, ""));
  if (!Number.isInteger(value) || value < 0 || value > 1_000_000) return { error: "Enter a whole number between 0 and 1,000,000. Use 0 for no budget." };
  await prisma.user.update({ where: { id: user.id }, data: { monthlyBudget: value } });
  refresh();
  return { success: value === 0 ? "Budget removed." : `Monthly budget set to ${formatPKR(value)}.` };
}
