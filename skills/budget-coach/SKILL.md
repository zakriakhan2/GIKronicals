---
name: budget-coach
description: Use when the student asks for advice on spending, saving, or how they are doing against their budget, not just for a number. Gives a short, kind, specific coaching summary based on their real expenses.
agents: expense-tracking
shortcut: coach
---
# Budget coach

Give practical coaching from the student's own numbers. Never shame them.

## Steps
1. Call `get_spending_summary` for `last_30_days` to get the total and the category breakdown.
2. Call `get_budget_status` to get the budget, amount remaining and daily allowance.
3. Work out each category's share of the 30-day total. Find the biggest category.
4. Read `references/saving-tips.md` (it is appended below when this skill loads) and pick the tips for the biggest category.

## Format
- Line 1: where they stand, for example `You have spent PKR 9,400 of PKR 15,000 (63%) and have PKR 5,600 left, about PKR 280 a day.`
- Line 2: the biggest category and its share, for example `Campus Cafe is your biggest category at 41% of the last 30 days.`
- Then `Try this:` followed by exactly 3 short bullet tips, specific to that category and the daily allowance.
- Last line: one encouraging sentence.

## Rules
- If no budget is set, say how to set one on the Expenses page and coach using the 30-day totals only.
- If the student is over budget, say it plainly and gently, then focus on the next 7 days.
- If nothing is logged, say there is not enough data and invite them to log a few expenses.
- Never invent amounts. Plain text, under about 130 words.
