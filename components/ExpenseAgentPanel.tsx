"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AgentResult } from "@/lib/agents/types";

type Msg = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "Log 350 PKR at Campus Cafe",
  "Spent 700 at campus restaurants yesterday",
  "How much have I spent this week?",
  "What would a Tarbela trip cost for 3 people?",
];

export default function ExpenseAgentPanel() {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [messages, busy]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setError("");
    setInput("");
    const history = messages;
    setMessages((m) => [...m, { role: "user", content: message }]);
    setBusy(true);
    try {
      const res = await fetch("/api/agents/expense", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history }),
      });
      const data: AgentResult & { error?: string } = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setMessages((m) => [...m, { role: "assistant", content: data.reply }]);
      if (data.logged?.length) router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card flex flex-col p-5" aria-labelledby="exp-agent-heading">
      <div className="flex items-center justify-between gap-2">
        <h2 id="exp-agent-heading" className="text-base font-semibold">Chat to log or ask</h2>
        <span className="rounded-full bg-brand/15 px-2.5 py-1 text-xs font-medium text-brand-light">Expense Agent</span>
      </div>

      <div className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1" aria-live="polite">
        {messages.length === 0 && (
          <div>
            <p className="text-sm text-slate-400">Write expenses the way you'd say them, or ask about your spending.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-navy-600 px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-navy-800">{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <p className={`max-w-[92%] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "bg-brand text-navy-950" : "bg-navy-800 text-slate-100"}`}>{m.content}</p>
          </div>
        ))}
        {busy && <p className="text-sm text-slate-400">Working on it...</p>}
        <div ref={endRef} />
      </div>

      {error && <p role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}

      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="mt-4 flex gap-2">
        <label htmlFor="exp-agent-input" className="sr-only">Message</label>
        <input id="exp-agent-input" value={input} onChange={(e) => setInput(e.target.value)} maxLength={500} className="input" placeholder="Log 350 PKR at Campus Cafe" />
        <button type="submit" disabled={busy || !input.trim()} className="btn-primary shrink-0">Send</button>
      </form>
    </section>
  );
}
