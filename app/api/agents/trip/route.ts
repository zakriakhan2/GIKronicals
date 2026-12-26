import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { askTripAgent } from "@/lib/agents/trip-agent";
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
  if (!user) return NextResponse.json({ error: "Sign in to use the trip planner." }, { status: 401 });
  if (user.role !== "STUDENT") return NextResponse.json({ error: "The planner is for student accounts." }, { status: 403 });

  let body: { message?: unknown; history?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body with a message." }, { status: 400 });
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) return NextResponse.json({ error: "Type a message first." }, { status: 400 });
  if (message.length > 500) return NextResponse.json({ error: "Keep messages under 500 characters." }, { status: 400 });

  try {
    const result = await askTripAgent({ userId: user.id, message, history: cleanHistory(body.history) });
    return NextResponse.json({ agent: "trip-dine", ...result });
  } catch (err) {
    console.error("[api/agents/trip]", err);
    return NextResponse.json({ error: "The trip planner hit a problem. Try again in a moment." }, { status: 500 });
  }
}
