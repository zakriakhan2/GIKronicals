"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AgentResult } from "@/lib/agents/types";

type Msg = { role: "user" | "assistant"; content: string; meta?: AgentResult };

export default function EventAgentPanel({ eventId, suggestions, heading = "Ask about events" }: {
  eventId?: string; suggestions: string[]; heading?: string;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [messages, busy]);

  async function ask(question: string) {
    const message = question.trim();
    if (!message || busy) return;
    setError("");
    setInput("");
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: "user", content: message }]);
    setBusy(true);
    try {
      const res = await fetch("/api/agents/events", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, eventId, history }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setMessages((m) => [...m, { role: "assistant", content: data.reply, meta: data }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card flex flex-col p-5" aria-labelledby="agent-heading">
      <div className="flex items-center justify-between gap-2">
        <h2 id="agent-heading" className="text-base font-semibold">{heading}</h2>
        <span className="rounded-full bg-brand/15 px-2.5 py-1 text-xs font-medium text-brand-light">Societies & Events Agent</span>
      </div>

      <div className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1" aria-live="polite">
        {messages.length === 0 && (
          <div>
            <p className="text-sm text-slate-400">Try one of these, or type your own question.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-navy-600 px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-navy-800">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "bg-brand text-navy-950" : "bg-navy-800 text-slate-100"}`}>
              <p className="whitespace-pre-wrap">{m.content}</p>
              {m.meta && (m.meta.sources.length > 0 || m.meta.mode === "ai") && (
                <div className="mt-2 space-y-1.5 border-t border-navy-600 pt-2 text-xs text-slate-400">
                  {m.meta.sources.length > 0 && (
                    <p>
                      Related:{" "}
                      {m.meta.sources.map((s, idx) => (
                        <span key={s.type + s.id}>
                          {idx > 0 && ", "}
                          {s.type === "event" ? <Link href={`/events/${s.id}`} className="text-brand-light hover:underline">{s.title}</Link> : s.title}
                        </span>
                      ))}
                    </p>
                  )}
                  {m.meta.mode === "ai" && <p>Answered with AI</p>}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && <p className="text-sm text-slate-400">Checking the calendar...</p>}
        <div ref={endRef} />
      </div>

      {error && <p role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}

      <form onSubmit={(e) => { e.preventDefault(); ask(input); }} className="mt-4 flex gap-2">
        <label htmlFor="agent-input" className="sr-only">Your question</label>
        <input id="agent-input" value={input} onChange={(e) => setInput(e.target.value)} maxLength={500} className="input"
          placeholder={eventId ? "Ask about this event" : "Ask about any event or society"} />
        <button type="submit" disabled={busy || !input.trim()} className="btn-primary shrink-0">Ask</button>
      </form>
    </section>
  );
}
