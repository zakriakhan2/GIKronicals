"use client";

import { useEffect, useMemo, useState } from "react";

type Tool = { exposedName: string; server: string; name: string; title?: string; description: string; inputSchema: { properties?: Record<string, { type?: string; description?: string; enum?: string[] }>; required?: string[] }; readOnly: boolean };
type Server = { name: string; transport: string; status: "connected" | "error"; error?: string; tools: number; prompts: number; url?: string };
type Listing = { servers: Server[]; tools: Tool[]; prompts: { server: string; name: string; description: string }[] };

const EXAMPLES: Record<string, unknown> = {
  search_events: { limit: 3 },
  get_event_details: { title: "SoftCom" },
  get_society_profile: { society: "ACM" },
  search_places: { kind: "DINE", max_cost_per_person: 700 },
  search_knowledge: { query: "how do I set my monthly budget?", top_k: 3 },
  get_spending_summary: { period: "last_30_days" },
  get_budget_status: {},
};

const STDIO_CONFIG = `{
  "mcpServers": {
    "gikronicles": {
      "command": "npx",
      "args": ["tsx", "mcp/stdio.ts"],
      "cwd": "/full/path/to/gikronicles"
    }
  }
}`;

export default function McpInspector({ isStudent }: { isStudent: boolean }) {
  const [data, setData] = useState<Listing | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("");
  const [args, setArgs] = useState("{}");
  const [output, setOutput] = useState("");
  const [meta, setMeta] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/mcp/inspect").then(async (r) => {
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Could not load MCP tools.");
      setData(j);
      const first = j.tools[0]?.exposedName ?? "";
      setSelected(first);
      setArgs(JSON.stringify(EXAMPLES[first] ?? {}, null, 2));
    }).catch((e) => setError(e instanceof Error ? e.message : "Could not load MCP tools."));
  }, []);

  const tool = useMemo(() => data?.tools.find((t) => t.exposedName === selected), [data, selected]);

  function pick(name: string) {
    setSelected(name); setArgs(JSON.stringify(EXAMPLES[name] ?? {}, null, 2)); setOutput(""); setMeta("");
  }

  async function run() {
    let parsed: unknown;
    try { parsed = JSON.parse(args || "{}"); } catch { setOutput("The arguments are not valid JSON."); return; }
    setBusy(true); setOutput(""); setMeta("");
    try {
      const res = await fetch("/api/mcp/inspect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tool: selected, args: parsed }) });
      const j = await res.json();
      if (!res.ok) { setOutput(j.error ?? "The call failed."); return; }
      setMeta(`tools/call ${j.call?.tool} · ${j.call?.ms} ms · ${j.call?.ok ? "ok" : "error"}`);
      setOutput(JSON.stringify(j.result, null, 2));
    } catch { setOutput("Could not reach the server."); } finally { setBusy(false); }
  }

  if (error) return <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>;
  if (!data) return <p className="text-sm text-slate-400">Connecting to the MCP server...</p>;

  return (
    <div className="space-y-6">
      <section className="card p-5" aria-labelledby="srv-h">
        <h2 id="srv-h" className="text-base font-semibold">Connected servers</h2>
        <ul className="mt-3 space-y-2">
          {data.servers.map((s) => (
            <li key={s.name} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-navy-600 bg-navy-950/40 px-3 py-2 text-sm">
              <span><span className="font-medium text-white">{s.name}</span> <span className="text-xs text-slate-400">· {s.transport}{s.url ? ` · ${s.url}` : ""}</span></span>
              <span className={`text-xs ${s.status === "connected" ? "text-emerald-300" : "text-red-300"}`}>
                {s.status === "connected" ? `connected · ${s.tools} tools · ${s.prompts} prompts` : s.error}
              </span>
            </li>
          ))}
        </ul>
        {!isStudent && <p className="mt-2 text-xs text-slate-400">Spending and budget tools are only offered on student accounts.</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-2" aria-labelledby="tools-h">
          <h2 id="tools-h" className="text-base font-semibold">Tools ({data.tools.length})</h2>
          <ul className="mt-3 space-y-1">
            {data.tools.map((t) => (
              <li key={t.exposedName}>
                <button type="button" onClick={() => pick(t.exposedName)} aria-pressed={t.exposedName === selected}
                  className={`w-full rounded-lg px-3 py-2 text-left ${t.exposedName === selected ? "bg-brand/15 text-brand-light" : "text-slate-300 hover:bg-navy-800"}`}>
                  <span className="font-mono text-sm">{t.exposedName}</span>
                  <span className="block text-xs text-slate-400">{t.description.length > 90 ? `${t.description.slice(0, 90)}...` : t.description}</span>
                </button>
              </li>
            ))}
          </ul>
          {data.prompts.length > 0 && (
            <>
              <h3 className="mt-5 text-sm font-semibold">Prompts ({data.prompts.length})</h3>
              <p className="mt-1 text-xs text-slate-400">The app&apos;s skills, published as MCP prompts: {data.prompts.map((p) => p.name).join(", ")}.</p>
            </>
          )}
        </section>

        <section className="card p-5 lg:col-span-3" aria-labelledby="try-h">
          <h2 id="try-h" className="text-base font-semibold">Try a tool</h2>
          {tool ? (
            <div className="mt-3 space-y-3">
              <p className="text-sm text-slate-300">{tool.description}</p>
              <details className="text-xs text-slate-400">
                <summary className="cursor-pointer text-slate-300">Input schema</summary>
                <ul className="mt-1 space-y-0.5 font-mono">
                  {Object.entries(tool.inputSchema.properties ?? {}).map(([k, v]) => (
                    <li key={k}>{k}{tool.inputSchema.required?.includes(k) ? "*" : ""}: {v.enum ? v.enum.join(" | ") : v.type}{v.description ? <span className="font-sans text-slate-500"> ({v.description})</span> : null}</li>
                  ))}
                  {Object.keys(tool.inputSchema.properties ?? {}).length === 0 && <li>No arguments</li>}
                </ul>
              </details>
              <div>
                <label htmlFor="mcp-args" className="label">Arguments (JSON)</label>
                <textarea id="mcp-args" value={args} onChange={(e) => setArgs(e.target.value)} rows={5} className="input font-mono" spellCheck={false} />
              </div>
              <button type="button" onClick={run} disabled={busy || !tool.readOnly} className="btn-primary">{busy ? "Calling..." : "Call tool"}</button>
              {meta && <p className="text-xs text-slate-400">{meta}</p>}
              {output && <pre aria-live="polite" className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-navy-950/60 p-3 text-xs leading-relaxed text-slate-200">{output}</pre>}
            </div>
          ) : <p className="mt-3 text-sm text-slate-400">Pick a tool on the left.</p>}
        </section>
      </div>

      <section className="card p-5" aria-labelledby="conn-h">
        <h2 id="conn-h" className="text-base font-semibold">Connect another app</h2>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div>
            <p className="text-sm font-medium text-slate-200">Local (stdio), for Claude Desktop or the MCP Inspector</p>
            <pre className="mt-2 overflow-auto rounded-lg bg-navy-950/60 p-3 text-xs text-slate-300">{`npm run mcp:server\nnpm run mcp:inspect`}</pre>
            <pre className="mt-2 overflow-auto rounded-lg bg-navy-950/60 p-3 text-xs text-slate-300">{STDIO_CONFIG}</pre>
          </div>
          <div>
            <p className="text-sm font-medium text-slate-200">Remote (Streamable HTTP)</p>
            <pre className="mt-2 overflow-auto rounded-lg bg-navy-950/60 p-3 text-xs text-slate-300">{`POST http://localhost:3000/api/mcp\nAuthorization: Bearer <MCP_API_TOKEN>`}</pre>
            <p className="mt-2 text-xs text-slate-400">Set <code>MCP_API_TOKEN</code> in <code>.env</code> to allow token access (public tools only). A signed-in browser session also works. To try another MCP server here, list it in <code>MCP_SERVERS</code> (Streamable HTTP); it will appear above with its tools.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
