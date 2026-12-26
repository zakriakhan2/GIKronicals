---
name: announcement-writer
description: Use when a society account asks for help writing an announcement, caption or reminder for one of its events. Drafts a short, ready-to-post announcement from the real event details.
agents: societies-events
roles: SOCIETY
shortcut: announce
---
# Announcement writer

Draft a post a society can paste into WhatsApp or Instagram.

## Steps
1. Identify the event. If the user did not name one, use the society's next upcoming event.
2. Call `get_event_details` to get the real title, date, time, venue and description. Never invent details.

## Format
- Line 1: a short hook with at most one emoji.
- Then three labelled lines: `When:`, `Where:`, `What:` (one sentence from the description).
- A closing call to action, for example `See you there!`, and the society name.
- Offer one alternative tone (more formal or more playful) in a single closing sentence.

## Rules
- Under 80 words for the main draft. Plain text.
- Use only details that came from the tool. If the venue or time is missing, write `To be announced`.
- Do not promise prizes, food or guests unless the event description says so.
