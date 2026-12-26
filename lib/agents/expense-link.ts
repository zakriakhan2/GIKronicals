import { estimateOutingCost, getBudgetStatus, type BudgetStatus } from "@/lib/services/expense-service";
import { formatPKR } from "@/lib/utils";
import type { Handoff } from "./types";

/**
 * The Trip & Dine agent's only route to cost and budget data. Every request goes through here to
 * the Expense Tracking agent's service layer and is recorded in `handoffs`, so the UI can show
 * exactly which agent-to-agent calls happened.
 */
export function createExpenseLink(userId: string) {
  const handoffs: Handoff[] = [];
  let budgetPromise: Promise<BudgetStatus> | null = null;
  const record = (request: string, response: string) =>
    handoffs.push({ from: "trip-dine", to: "expense-tracking", request, response });

  return {
    handoffs,

    async estimate(placeName: string, people = 1) {
      const est = await estimateOutingCost(placeName, { people, userId });
      record(
        `Cost estimate for ${placeName}${people > 1 ? ` (${people} people)` : ""}`,
        est ? `${formatPKR(est.perPerson.avg)} per person (${formatPKR(est.perPerson.min)} to ${formatPKR(est.perPerson.max)})` : "No match",
      );
      return est;
    },

    budget(): Promise<BudgetStatus> {
      if (!budgetPromise) {
        budgetPromise = getBudgetStatus(userId).then((b) => {
          record(
            "Current budget status",
            b.status === "no_budget" ? "No monthly budget set" : `${formatPKR(b.remaining)} left of ${formatPKR(b.monthlyBudget)} (${b.percentUsed}% used)`,
          );
          return b;
        });
      }
      return budgetPromise;
    },
  };
}

export type ExpenseLink = ReturnType<typeof createExpenseLink>;
