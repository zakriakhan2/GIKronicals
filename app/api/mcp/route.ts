import { timingSafeEqual } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getCurrentUser } from "@/lib/auth";
import { createGikMcpServer } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";

/**
 * Streamable HTTP endpoint for the Gikronicles MCP server. Point the MCP Inspector or any remote MCP
 * client at http://localhost:3000/api/mcp.
 *
 * Access: a signed-in browser session (gets the student's private tools too), or
 * `Authorization: Bearer <MCP_API_TOKEN>` when that variable is set (public tools only).
 * Stateless: every request gets its own server and transport, so nothing is kept between calls.
 */
function bearerOk(req: Request): boolean {
  const expected = process.env.MCP_API_TOKEN?.trim();
  const given = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!expected || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(req: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user && !bearerOk(req)) {
    return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32001, message: "Sign in, or send Authorization: Bearer <MCP_API_TOKEN>." }, id: null }), {
      status: 401, headers: { "Content-Type": "application/json" },
    });
  }
  const server = createGikMcpServer({ userId: user?.role === "STUDENT" ? user.id : undefined });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    // The response body is already built in JSON mode, so the pair can be released.
    void transport.close().catch(() => undefined);
  }
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
