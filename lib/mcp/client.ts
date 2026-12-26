import type Anthropic from "@anthropic-ai/sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { McpCall } from "@/lib/agents/types";
import { createGikMcpServer, SERVER_INFO, type McpContext } from "./server";

/**
 * MCP client used by the agents. It speaks real MCP (initialize, tools/list, tools/call) to:
 *   - the built-in Gikronicles server, in-process over an in-memory transport;
 *   - any extra servers listed in MCP_SERVERS (Streamable HTTP), shown on the MCP page.
 *
 * Agents never import the tool functions directly: they discover tools with tools/list and call them with
 * tools/call, so swapping in a different MCP server changes nothing in the agent code.
 */
export type McpTool = { server: string; name: string; title?: string; description: string; inputSchema: Record<string, unknown>; readOnly: boolean };
export type McpServerStatus = { name: string; transport: "in-process" | "streamable-http"; status: "connected" | "error"; error?: string; tools: number; prompts: number; url?: string };

type Connection = { name: string; transport: McpServerStatus["transport"]; client: Client; url?: string };
const BUILT_IN = SERVER_INFO.name;

type ExternalConfig = { name: string; url: string; headers?: Record<string, string> };
function externalServers(): ExternalConfig[] {
  try {
    const parsed = JSON.parse(process.env.MCP_SERVERS || "[]");
    return Array.isArray(parsed) ? parsed.filter((s): s is ExternalConfig => typeof s?.name === "string" && typeof s?.url === "string" && s.name !== BUILT_IN) : [];
  } catch {
    return [];
  }
}

const withTimeout = <T,>(p: Promise<T>, ms: number, what: string) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`${what} timed out after ${ms} ms`)), ms))]);

/** Converts an MCP tool's JSON Schema into the tool format the agent loops hand to the language model. */
function toLlmTool(t: McpTool, exposedName: string): Anthropic.Tool {
  const { $schema: _ignored, additionalProperties: _ap, ...schema } = t.inputSchema as Record<string, unknown>;
  void _ignored; void _ap;
  return { name: exposedName, description: t.description, input_schema: { type: "object", properties: {}, ...schema } as Anthropic.Tool["input_schema"] };
}

export async function openMcp(ctx: McpContext = {}, opts: { includeExternal?: boolean } = {}) {
  const connections: Connection[] = [];
  const failures: McpServerStatus[] = [];
  const calls: McpCall[] = [];

  // Built-in server, in-process.
  {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const server = createGikMcpServer(ctx);
    await server.connect(serverSide);
    const client = new Client({ name: "gikronicles-agents", version: "1.0.0" });
    await client.connect(clientSide);
    connections.push({ name: BUILT_IN, transport: "in-process", client });
  }

  if (opts.includeExternal) {
    await Promise.all(externalServers().map(async (cfg) => {
      try {
        const client = new Client({ name: "gikronicles-agents", version: "1.0.0" });
        const transport = new StreamableHTTPClientTransport(new URL(cfg.url), { requestInit: { headers: cfg.headers } });
        await withTimeout(client.connect(transport), 5000, `Connecting to ${cfg.name}`);
        connections.push({ name: cfg.name, transport: "streamable-http", client, url: cfg.url });
      } catch (e) {
        failures.push({ name: cfg.name, transport: "streamable-http", status: "error", error: e instanceof Error ? e.message : String(e), tools: 0, prompts: 0, url: cfg.url });
      }
    }));
  }

  const tools = new Map<string, { conn: Connection; tool: McpTool }>(); // exposed name -> tool
  async function discover() {
    if (tools.size) return;
    for (const conn of connections) {
      const { tools: list } = await conn.client.listTools();
      for (const t of list) {
        const exposed = conn.name === BUILT_IN ? t.name : `${conn.name}__${t.name}`;
        tools.set(exposed, {
          conn,
          tool: { server: conn.name, name: t.name, title: t.title ?? t.annotations?.title, description: t.description ?? "", inputSchema: t.inputSchema as Record<string, unknown>, readOnly: !!t.annotations?.readOnlyHint },
        });
      }
    }
  }

  return {
    calls,

    /** tools/list across connected servers. */
    async listTools(names?: string[]): Promise<(McpTool & { exposedName: string })[]> {
      await discover();
      return [...tools.entries()].filter(([n]) => !names || names.includes(n)).map(([exposedName, v]) => ({ ...v.tool, exposedName }));
    },

    /** The same tools in the shape the agent loops pass to the language model. */
    async llmTools(names?: string[]): Promise<Anthropic.Tool[]> {
      await discover();
      return [...tools.entries()].filter(([n]) => !names || names.includes(n)).map(([n, v]) => toLlmTool(v.tool, n));
    },

    /** tools/call. Returns the parsed JSON result, or `{ error }` if the tool failed. */
    async call(exposedName: string, args: unknown = {}): Promise<unknown> {
      await discover();
      const entry = tools.get(exposedName);
      if (!entry) return { error: `Unknown MCP tool ${exposedName}` };
      const t0 = Date.now();
      let ok = true;
      try {
        const res = await entry.conn.client.callTool({ name: entry.tool.name, arguments: (args ?? {}) as Record<string, unknown> });
        ok = !res.isError;
        const text = (res.content as { type: string; text?: string }[] | undefined)?.filter((c) => c.type === "text").map((c) => c.text).join("\n") ?? "";
        try { return JSON.parse(text); } catch { return ok ? { text } : { error: text || "Tool failed" }; }
      } catch (e) {
        ok = false;
        return { error: e instanceof Error ? e.message : "MCP call failed" };
      } finally {
        calls.push({ server: entry.conn.name, tool: entry.tool.name, ms: Date.now() - t0, ok });
      }
    },

    async listPrompts() {
      const out: { server: string; name: string; description: string }[] = [];
      for (const conn of connections) {
        try {
          const { prompts } = await conn.client.listPrompts();
          out.push(...prompts.map((p) => ({ server: conn.name, name: p.name, description: p.description ?? "" })));
        } catch { /* a server without prompts is fine */ }
      }
      return out;
    },

    async status(): Promise<McpServerStatus[]> {
      await discover();
      const ok: McpServerStatus[] = [];
      for (const conn of connections) {
        let prompts = 0;
        try { prompts = (await conn.client.listPrompts()).prompts.length; } catch { /* none */ }
        ok.push({ name: conn.name, transport: conn.transport, status: "connected", tools: [...tools.values()].filter((t) => t.conn === conn).length, prompts, url: conn.url });
      }
      return [...ok, ...failures];
    },

    async close() {
      await Promise.allSettled(connections.map((c) => c.client.close()));
    },
  };
}
export type McpSession = Awaited<ReturnType<typeof openMcp>>;
