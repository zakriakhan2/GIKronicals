---
title: Gikronicles user guide
---
# Gikronicles user guide

Gikronicles is a companion app for students at the Ghulam Ishaq Khan Institute (GIKI), Topi. It brings society events, meals and short trips around campus, and daily spending into one place, with an AI assistant that can answer questions across all three.

## Accounts and roles

There are two kinds of account. A student account can browse events, track expenses, plan trips and meals, and use the AI Command Hub. A society account can do everything a student can see on the events side, and can also post, edit and delete the society's own events in the Society portal. Expense tracking and the Trip & Dine planner are only for student accounts.

## Events calendar

The Events calendar lists upcoming society events in an agenda view, and a Month view shows them on a calendar grid. You can filter by hosting society, by category (technical, workshop, competition, conference, cultural, academic, social or sports) and by keyword. Opening an event shows its description, venue, time, the hosting society, and any recorded past editions. You can ask the assistant questions about that event from its page, for example which society is hosting it.

## Society portal

Society accounts use the Society portal to post a new event with a title, venue, start and end time, category and description. A society can edit or delete only its own events, and can edit its society profile, including its background and flagship initiatives. Events posted in the portal appear on the student calendar straight away.

## Expense tracker

Students log spending in Pakistani rupees (PKR) in four categories: Mess, Campus Cafe, Campus Restaurants, and Trips & Outings. There are three ways to log an expense: the Quick log button with preset amounts, a typed message to the assistant such as "Log 350 PKR at Campus Cafe", or the one-click Log this outing button on a Trip & Dine recommendation.

The Expenses page shows totals, a category breakdown chart and daily bars. You can switch the range between the last week, this month and the last 30 days.

## Monthly budget

Each student can set a monthly budget in PKR on the Expenses page. The default is PKR 15,000 per month, and setting it to zero means no budget. Once a budget is set, the app shows how much has been spent, how much remains, the percentage used, and a daily allowance for the days left in the month.

## Trip & Dine planner

The planner suggests places to eat and short trips near campus. You can set a maximum cost per person and a maximum distance, and filter by keyword such as BBQ, fish, scenic or hike. Each recommendation shows the estimated cost per person, the distance, and a budget verdict. The verdict is comfortable when the cost fits easily in the money you have left this month, tight when it uses a large share of it, and over budget when it costs more than you have left.

The planner never works out costs itself. It asks the Expense Tracking agent for every cost estimate and budget check, and the app shows these agent-to-agent calls so you can see them.

## AI Command Hub

The AI Command Hub is a chat window where one main agent reads your request and delegates to specialist agents: Societies & Events, Expense Tracking, Trip & Dine Planner, and Campus Knowledge. It can combine them in one answer, for example finding this week's events and then suggesting a dinner spot that fits your budget. Badges show which agents are working. The Hub is also available as a floating drawer on every page.

If no AI key is configured, every agent uses a built-in rule-based mode, so the app still works. With a Gemini or Claude key the agents use a language model with tool calling.

## What the app does not do

Gikronicles does not take online payments, order or deliver food, or book rides and transport. Costs and distances for places are approximate estimates that the team can edit. Past editions of events show only what societies have recorded, so attendance numbers and results may be missing.

## Your data

Everything runs locally with an SQLite database file, so there is no external database. Expenses are private to the student who logged them.
