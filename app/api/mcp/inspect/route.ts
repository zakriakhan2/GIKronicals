import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { openMcp } from "@/lib/mcp/client";
import { listSkills } from "@/lib/skills/loader";

export const dynamic = "force-dynamic";

/** Powers the MCP page: GET lists servers, tools and prompts; POST calls one tool as the signed-in user. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const mcp = await openMcp({ userId: user.role === "STUDENT" ? user.id : undefined }, { includeExternal: true });
  try {
    const [servers, tools, prompts] = await Promise.all([mcp.status(), mcp.listTools(), mcp.listPrompts()]);
    return NextResponse.json({ servers, tools, prompts, skills: listSkills().length });
  } finally {
    await mcp.close();
  }
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  let body: { tool?: unknown; args?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Send JSON: { tool, args }." }, { status: 400 }); }
  if (typeof body.tool !== "string" || !body.tool) return NextResponse.json({ error: "Missing tool name." }, { status: 400 });

  const mcp = await openMcp({ userId: user.role === "STUDENT" ? user.id : undefined }, { includeExternal: true });
  try {
    const tools = await mcp.listTools();
    const tool = tools.find((t) => t.exposedName === body.tool);
    if (!tool) return NextResponse.json({ error: `No tool named ${body.tool} on the connected servers.` }, { status: 404 });
    // The playground is read-only: refuse anything a server has not marked read-only.
    if (!tool.readOnly) return NextResponse.json({ error: "The inspector only runs read-only tools." }, { status: 403 });
    const result = await mcp.call(tool.exposedName, body.args ?? {});
    return NextResponse.json({ result, call: mcp.calls[0] });
  } finally {
    await mcp.close();
  }
}
