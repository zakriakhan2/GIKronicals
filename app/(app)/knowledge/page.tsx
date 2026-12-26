import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getIndexStats } from "@/lib/rag/pipeline";
import KnowledgeConsole from "@/components/KnowledgeConsole";

export const metadata: Metadata = { title: "Knowledge base (RAG)" };
export const dynamic = "force-dynamic";

export default async function KnowledgePage() {
  await requireUser();
  const stats = await getIndexStats();
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Knowledge base</h1>
        <p className="mt-1 text-slate-400">The Campus Knowledge agent answers from these documents using a retrieval-augmented generation (RAG) pipeline. Search it directly to see what it retrieves, or add a document.</p>
      </header>
      <KnowledgeConsole initial={stats} />
    </div>
  );
}
