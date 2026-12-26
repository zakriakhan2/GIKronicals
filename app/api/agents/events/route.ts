import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { askEventsAgent } from "@/lib/agents/events-agent";
import type { ChatTurn } from "@/lib/agents/types";

export const dynamic = "force-dynamic";

function cleanHistory(input: unknown): ChatTurn[] {
  if (!Array.isArray(input)) return [];
  const turns = input
    .filter((t): t is ChatTurn => !!t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string")
    .map((t) => ({ role: t.role, content: t.content.slice(0, 1500) }))
    .slice(-8);
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns;
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to use the events assistant." }, { status: 401 });

  let body: { message?: unknown; eventId?: unknown; history?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body with a message." }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) return NextResponse.json({ error: "Type a question first." }, { status: 400 });
  if (message.length > 500) return NextResponse.json({ error: "Keep questions under 500 characters." }, { status: 400 });

  const eventId = typeof body.eventId === "string" && body.eventId ? body.eventId : undefined;

  try {
    const result = await askEventsAgent({ message, eventId, history: cleanHistory(body.history) });
    return NextResponse.json({ agent: "societies-events", ...result });
  } catch (err) {
    console.error("[api/agents/events]", err);
    return NextResponse.json({ error: "The events assistant hit a problem. Try again in a moment." }, { status: 500 });
  }
}
