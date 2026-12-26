import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import HubChat from "@/components/HubChat";
import type { Role } from "@/lib/constants";

export const metadata: Metadata = { title: "AI Command Hub" };

export default async function HubPage({ searchParams }: { searchParams: { q?: string } }) {
  const user = await requireUser();
  const q = typeof searchParams.q === "string" ? searchParams.q.slice(0, 600) : undefined;
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">AI Command Hub</h1>
        <p className="mt-1 text-slate-400">The main agent reads your request, calls the agents it needs in order, and combines what they find.</p>
      </header>
      <HubChat role={user.role as Role} variant="page" initialPrompt={q} />
    </div>
  );
}
