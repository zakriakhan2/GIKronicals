/**
 * Runs the Gikronicles MCP server over stdio, for Claude Desktop, the MCP Inspector or any local MCP host.
 *
 *   npm run mcp:server
 *
 * Exposes the public tools (events, societies, places, knowledge search) and the skills as prompts.
 * Private tools (spending, budget) need a signed-in student, so they are only available inside the app.
 * stdout is reserved for the protocol, so anything we log goes to stderr.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createGikMcpServer } from "@/lib/mcp/server";

// tsx does not read .env by itself. Load it so DATABASE_URL and the Gemini key are available (Node 20.12+).
try { (process as unknown as { loadEnvFile?: (p?: string) => void }).loadEnvFile?.(".env"); } catch { /* no .env file */ }

async function main() {
  const server = createGikMcpServer({});
  await server.connect(new StdioServerTransport());
  console.error("Gikronicles MCP server running on stdio");
}

main().catch((err) => {
  console.error("MCP server failed to start:", err);
  process.exit(1);
});
