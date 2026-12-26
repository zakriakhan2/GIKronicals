import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import McpInspector from "@/components/McpInspector";

export const metadata: Metadata = { title: "MCP tools" };
export const dynamic = "force-dynamic";

export default async function McpPage() {
  const user = await requireUser();
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">MCP tools</h1>
        <p className="mt-1 text-slate-400">Gikronicles has a Model Context Protocol (MCP) server. The agents connect to it as an MCP client, discover its tools with <code>tools/list</code> and call them with <code>tools/call</code>. The same server is available to other apps over HTTP or stdio.</p>
      </header>
      <McpInspector isStudent={user.role === "STUDENT"} />
    </div>
  );
}
