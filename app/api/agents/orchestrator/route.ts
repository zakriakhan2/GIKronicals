import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { askOrchestrator } from "@/lib/agents/orchestrator";
import type { ChatTurn, StreamEvent } from "@/lib/agents/types";
import type { Role } from "@/lib/constants";
import { getSkill } from "@/lib/skills/loader";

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
  if (!user) return NextResponse.json({ error: "Sign in to use the command hub." }, { status: 401 });

  let body: { message?: unknown; history?: unknown; skill?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body with a message." }, { status: 400 });
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) return NextResponse.json({ error: "Type a message first." }, { status: 400 });
  if (message.length > 600) return NextResponse.json({ error: "Keep messages under 600 characters." }, { status: 400 });

  const history = cleanHistory(body.history);
  // Optional slash-command skill. Ignore names that don't exist or that this role may not use.
  const requested = typeof body.skill === "string" ? getSkill(body.skill) : null;
  const skill = requested && (requested.roles.length === 0 || requested.roles.includes(user.role)) ? requested.name : undefined;
  const encoder = new TextEncoder();

  // Stream each delegation as it starts and finishes so the UI badges update live.
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: StreamEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      try {
        const result = await askOrchestrator({ user: { id: user.id, role: user.role as Role, societyShortName: user.society?.shortName }, message, history, skill }, send);
        send({ type: "final", result });
      } catch (err) {
        console.error("[api/agents/orchestrator]", err);
        send({ type: "error", message: "The command hub hit a problem. Try again in a moment." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform" },
  });
}
