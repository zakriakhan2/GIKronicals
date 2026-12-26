"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AgentId, Delegation, OrchestratorResult, StreamEvent } from "@/lib/agents/types";
import type { Role } from "@/lib/constants";
import { AgentHub } from "./AgentHub";
import { AgentBadge } from "./AgentBadge";
import RecommendationCard from "./RecommendationCard";
import { Icon } from "./Icon";
import { SKILL_SHORTCUTS, parseSlashCommand } from "@/lib/skills/shortcuts";

type Msg = {
  role: "user" | "assistant";
  content: string;
  routing?: AgentId[];
  delegations?: Delegation[];
  result?: OrchestratorResult;
  pending?: boolean;
};

const STUDENT_PROMPTS = [
  "What society events are happening this week, and suggest a dinner spot under 700 PKR based on my cafe spending so far?",
  "Log 350 PKR at Campus Cafe, then show me events tomorrow",
  "Which society hosts SoftCom, and how much have I spent this week?",
  "Plan an outing under 1500 PKR and tell me if it fits my budget",
  "Where can I borrow textbooks for free, and how do I set my monthly budget?",
];
const SOCIETY_PROMPTS = [
  "What events are happening this week?",
  "Tell me about the Science Society",
  "Which society hosts ENOVATE, and how did past editions go?",
  "How do societies post events in the portal?",
];

export default function HubChat({ role, variant, initialPrompt }: { role: Role; variant: "page" | "drawer"; initialPrompt?: string }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const sentInitial = useRef(false);
  const prompts = role === "STUDENT" ? STUDENT_PROMPTS : SOCIETY_PROMPTS;

  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [messages, busy]);

  useEffect(() => {
    if (initialPrompt && !sentInitial.current) {
      sentInitial.current = true;
      void send(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patchPending = (fn: (m: Msg) => Msg) =>
    setMessages((all) => all.map((m, i) => (i === all.length - 1 && m.pending ? fn(m) : m)));

  function handle(event: StreamEvent) {
    if (event.type === "route") patchPending((m) => ({ ...m, routing: event.agents }));
    else if (event.type === "delegation") {
      patchPending((m) => {
        const list = m.delegations ?? [];
        const exists = list.some((d) => d.id === event.delegation.id);
        return { ...m, delegations: exists ? list.map((d) => (d.id === event.delegation.id ? event.delegation : d)) : [...list, event.delegation] };
      });
    } else if (event.type === "final") {
      patchPending((m) => ({ ...m, content: event.result.reply, result: event.result, delegations: event.result.delegations, routing: event.result.routing, pending: false }));
    } else if (event.type === "error") {
      throw new Error(event.message);
    }
  }

  async function send(text: string, forcedSkill?: string) {
    const typed = text.trim();
    if (!typed || busy) return;
    // "/digest next week" runs the weekly-digest skill with "next week" as the request.
    const cmd = forcedSkill ? null : parseSlashCommand(typed, role);
    const skill = forcedSkill ?? cmd?.skill;
    const message = cmd ? cmd.message : typed;
    setError("");
    setInput("");
    const history = messages.filter((m) => !m.pending).map(({ role: r, content }) => ({ role: r, content }));
    setMessages((all) => [...all, { role: "user", content: typed }, { role: "assistant", content: "", pending: true }]);
    setBusy(true);
    try {
      const res = await fetch("/api/agents/orchestrator", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, history, skill }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Something went wrong.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) if (line.trim()) handle(JSON.parse(line) as StreamEvent);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      setMessages((all) => all.filter((m) => !m.pending));
    } finally {
      setBusy(false);
    }
  }

  const last = [...messages].reverse().find((m) => m.role === "assistant");
  const running = (last?.delegations ?? []).filter((d) => d.status === "running").map((d) => d.agent);
  const touched = (last?.delegations ?? []).filter((d) => d.status === "done").map((d) => d.agent);

  const conversation = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={`space-y-4 overflow-y-auto pr-1 ${variant === "page" ? "max-h-[34rem] min-h-64" : "flex-1"}`} aria-live="polite" aria-busy={busy}>
        {messages.length === 0 && (
          <div>
            <p className="text-sm text-slate-400">Ask anything about campus events, your spending, where to go, or how the app works. I'll bring in the right agents and combine their answers.</p>
            {variant === "drawer" && (
              <div className="mt-3 flex flex-col gap-2">
                {prompts.map((p) => (
                  <button key={p} type="button" onClick={() => send(p)} className="rounded-lg border border-navy-600 px-3 py-2 text-left text-xs text-slate-200 hover:bg-navy-800">{p}</button>
                ))}
              </div>
            )}
          </div>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[92%] whitespace-pre-wrap rounded-xl bg-brand px-3.5 py-2.5 text-sm text-navy-950">{m.content}</p>
            </div>
          ) : (
            <div key={i} className="space-y-3">
              {(m.routing?.length || m.delegations?.length) ? (
                <div className="flex flex-wrap gap-2" aria-label="Agents working on this request">
                  {(m.delegations ?? []).map((d) => <AgentBadge key={d.id} agent={d.agent} status={d.status} title={d.request} />)}
                  {m.pending && (m.routing ?? []).filter((a) => !(m.delegations ?? []).some((d) => d.agent === a)).map((a) => <AgentBadge key={a} agent={a} status="queued" />)}
                </div>
              ) : null}
              {m.pending ? (
                <p className="text-sm text-slate-400">{m.delegations?.length ? "Collecting answers..." : "Working out which agents to ask..."}</p>
              ) : (
                <p className="max-w-[96%] whitespace-pre-wrap rounded-xl bg-navy-800 px-3.5 py-2.5 text-sm leading-relaxed text-slate-100">{m.content}</p>
              )}
              {!m.pending && m.result && (
                <>
                  {m.result.logged && m.result.logged.length > 0 && (
                    <p className="text-xs text-emerald-300">Recorded {m.result.logged.length} {m.result.logged.length === 1 ? "expense" : "expenses"}. <Link href="/expenses" className="underline">View expenses</Link></p>
                  )}
                  {m.result.sources.length > 0 && !(m.result.citations?.length) && (
                    <p className="text-xs text-slate-400">
                      Related:{" "}
                      {m.result.sources.map((s, idx) => (
                        <span key={s.type + s.id}>{idx > 0 && ", "}{s.type === "event" ? <Link href={`/events/${s.id}`} className="text-brand-light hover:underline">{s.title}</Link> : s.title}</span>
                      ))}
                    </p>
                  )}
                  {m.result.handoffs && m.result.handoffs.length > 0 && (
                    <details className="rounded-lg border border-navy-700 px-3 py-2 text-xs text-slate-400">
                      <summary className="cursor-pointer font-medium text-slate-300">Trip agent asked the Expense agent ({m.result.handoffs.length} calls)</summary>
                      <ul className="mt-1 space-y-0.5">{m.result.handoffs.map((h, idx) => <li key={idx}>{h.request}: <span className="text-slate-200">{h.response}</span></li>)}</ul>
                    </details>
                  )}
                  {m.result.recommendations?.map((r) => <RecommendationCard key={r.placeId} rec={r} />)}
                  {m.result.skillsUsed && m.result.skillsUsed.length > 0 && (
                    <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                      <Icon name="wand" size={14} className="text-[#C4A1FF]" /> Skill used:
                      {m.result.skillsUsed.map((k) => <span key={k} className="rounded-full border border-[#C4A1FF]/40 bg-[#C4A1FF]/10 px-2 py-0.5 font-medium text-[#C4A1FF]">{k}</span>)}
                    </p>
                  )}
                  {m.result.citations && m.result.citations.length > 0 && (
                    <div className="rounded-lg border border-navy-700 px-3 py-2 text-xs text-slate-400">
                      <p className="mb-1 flex items-center gap-1.5 font-medium text-slate-300"><Icon name="book" size={14} className="text-[#C4A1FF]" /> Sources from the knowledge base</p>
                      <ol className="space-y-1">
                        {m.result.citations.map((c) => (
                          <li key={c.n} title={c.snippet}>
                            <span className="font-mono text-slate-300">[{c.n}]</span>{" "}
                            {c.url?.startsWith("/") ? <Link href={c.url} className="text-brand-light hover:underline">{c.title}</Link> : c.title}
                            {c.heading && c.heading !== c.title ? <span> › {c.heading}</span> : null}
                            <span className="text-slate-500"> · {c.source}{c.score !== null ? ` · match ${c.score.toFixed(2)}` : ""}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                  {(m.result.toolsUsed.length > 0 || (m.result.mcpCalls?.length ?? 0) > 0) && (
                    <details className="rounded-lg border border-navy-700 px-3 py-2 text-xs text-slate-400">
                      <summary className="cursor-pointer font-medium text-slate-300">How this was answered ({m.result.mode === "ai" ? "AI model" : "built-in rules"})</summary>
                      <div className="mt-2 space-y-2">
                        {(m.result.mcpCalls?.length ?? 0) > 0 && (
                          <div>
                            <p className="font-medium text-slate-300">MCP calls</p>
                            <ul className="font-mono">{m.result.mcpCalls!.map((c, idx) => <li key={idx} className={c.ok ? "" : "text-red-300"}>{c.server} · {c.tool} · {c.ms} ms</li>)}</ul>
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-slate-300">Tools used by agents</p>
                          <p className="font-mono">{[...new Set(m.result.toolsUsed)].join(", ")}</p>
                        </div>
                      </div>
                    </details>
                  )}
                </>
              )}
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>

      {error && <p role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}

      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Skills">
        {SKILL_SHORTCUTS.filter((k) => k.roles.includes(role)).map((k) => (
          <button key={k.command} type="button" disabled={busy} onClick={() => void send(k.defaultMessage, k.skill)}
            title={`Runs the ${k.skill} skill. You can also type ${k.command} followed by your request.`}
            className="inline-flex items-center gap-1 rounded-full border border-[#C4A1FF]/40 px-2.5 py-1 text-xs text-[#C4A1FF] hover:bg-[#C4A1FF]/10 disabled:opacity-60">
            <Icon name="wand" size={12} /> {k.command}
          </button>
        ))}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="mt-2 flex gap-2">
        <label htmlFor={`hub-input-${variant}`} className="sr-only">Message to Gikronicles</label>
        <input id={`hub-input-${variant}`} value={input} onChange={(e) => setInput(e.target.value)} maxLength={600} className="input" placeholder="Ask anything, or type / to use a skill" />
        <button type="submit" disabled={busy || !input.trim()} className="btn-primary shrink-0">Send</button>
      </form>
    </div>
  );

  if (variant === "drawer") return <div className="flex h-full min-h-0 flex-col">{conversation}</div>;

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <aside className="space-y-4 lg:col-span-2">
        <div className="card p-4">
          <AgentHub className="mx-auto w-full max-w-sm" active={running} recent={touched} />
          <p className="mt-2 text-center text-xs text-slate-400">{busy ? "Agents are working on your request" : "The main agent routes each request to the agents it needs"}</p>
        </div>
        <div className="card p-4">
          <h2 className="text-sm font-semibold">Try a multi-part request</h2>
          <ul className="mt-3 space-y-2">
            {prompts.map((p) => (
              <li key={p}><button type="button" onClick={() => send(p)} disabled={busy} className="w-full rounded-lg border border-navy-600 px-3 py-2 text-left text-xs text-slate-200 hover:bg-navy-800 disabled:opacity-60">{p}</button></li>
            ))}
          </ul>
        </div>
      </aside>
      <section className="card flex flex-col p-5 lg:col-span-3" aria-label="Conversation with Gikronicles">{conversation}</section>
    </div>
  );
}
