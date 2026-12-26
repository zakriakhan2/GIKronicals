import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getLlm } from "@/lib/agents/llm";

export const dynamic = "force-dynamic";

/** Open /api/agents/status while signed in to check whether the AI model connection works. */
export async function GET() {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const llm = getLlm();
  if (!llm) {
    return NextResponse.json({
      configured: false,
      mode: "local (built-in rules)",
      hint: "No usable key found. Add GEMINI_API_KEY (free, from aistudio.google.com/apikey) to .env, then restart npm run dev.",
    });
  }
  try {
    const res = await llm.client.messages.create({
      model: llm.model, max_tokens: 50, messages: [{ role: "user", content: "Reply with the single word OK." }],
    });
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    return NextResponse.json({ configured: true, provider: llm.provider, ok: true, reply: text || "(empty reply)" });
  } catch (e) {
    const status = (e as { status?: number }).status;
    const message = e instanceof Error ? e.message : String(e);
    const hint =
      status === 400 || status === 401 || status === 403 ? "The key was rejected. Re-copy it from aistudio.google.com/apikey and make sure there are no spaces or quotes inside the value."
      : status === 404 ? "No Gemini model name worked. Set GEMINI_MODEL in .env to a model listed in Google AI Studio."
      : status === 429 ? "Free-tier limit reached. Wait a minute and try again. The app falls back to built-in answers meanwhile."
      : "Could not reach the model. Check your internet connection.";
    return NextResponse.json({ configured: true, provider: llm.provider, ok: false, status: status ?? null, error: message.slice(0, 400), hint });
  }
}
