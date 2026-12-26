import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { deleteUpload, saveUpload } from "@/lib/rag/corpus";
import { getIndexStats, markStale, searchKnowledge } from "@/lib/rag/pipeline";

export const dynamic = "force-dynamic";

/** Backs the Knowledge page: index stats, search (with per-stage timings), upload, delete and re-index. */
export async function GET() {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return NextResponse.json(await getIndexStats());
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  let body: { action?: unknown; query?: unknown; title?: unknown; text?: unknown; docId?: unknown; topK?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Send a JSON body." }, { status: 400 }); }

  try {
    switch (body.action) {
      case "search": {
        const query = typeof body.query === "string" ? body.query.trim() : "";
        if (query.length < 2 || query.length > 300) return NextResponse.json({ error: "Type a question of 2 to 300 characters." }, { status: 400 });
        const topK = Math.min(Math.max(Number(body.topK) || 5, 1), 8);
        return NextResponse.json(await searchKnowledge(query, { topK }));
      }
      case "add": {
        const title = typeof body.title === "string" ? body.title.trim() : "";
        const text = typeof body.text === "string" ? body.text.trim() : "";
        if (!title || title.length > 120) return NextResponse.json({ error: "Give the document a title (up to 120 characters)." }, { status: 400 });
        if (text.length < 40) return NextResponse.json({ error: "The document needs at least a couple of sentences." }, { status: 400 });
        if (text.length > 60_000) return NextResponse.json({ error: "Documents are limited to 60,000 characters." }, { status: 400 });
        saveUpload(title, text, user.name);
        markStale();
        return NextResponse.json(await getIndexStats());
      }
      case "delete": {
        if (typeof body.docId !== "string" || !deleteUpload(body.docId)) return NextResponse.json({ error: "Only uploaded documents can be deleted." }, { status: 400 });
        markStale();
        return NextResponse.json(await getIndexStats());
      }
      case "reindex":
        return NextResponse.json(await getIndexStats(true));
      default:
        return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }
  } catch (err) {
    console.error("[api/knowledge]", err);
    return NextResponse.json({ error: "The knowledge base hit a problem. Try again." }, { status: 500 });
  }
}
