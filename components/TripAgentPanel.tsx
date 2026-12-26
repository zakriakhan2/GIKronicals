"use client";

import { useEffect, useRef, useState } from "react";
import type { AgentResult } from "@/lib/agents/types";
import RecommendationCard from "./RecommendationCard";

type Msg = { role: "user" | "assistant"; content: string; result?: AgentResult };

const SUGGESTIONS = [
  "Cheap dinner near campus under 500 PKR",
  "A scenic day trip for 3 friends, nothing over 2000 each",
  "Can I afford Tarbela Dam this month?",
  "BBQ or fish somewhere in Topi or Ghazi",
];

export default function TripAgentPanel() {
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
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: "user", content: message }]);
    setBusy(true);
    try {
      const res = await fetch("/api/agents/trip", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history }),
      });
      const data: AgentResult & { error?: string } = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setMessages((m) => [...m, { role: "assistant", content: data.reply, result: data }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card flex flex-col p-5" aria-labelledby="trip-agent-heading">
      <div className="flex items-center justify-between gap-2">
        <h2 id="trip-agent-heading" className="text-base font-semibold">Ask the planner</h2>
        <span className="rounded-full bg-brand/15 px-2.5 py-1 text-xs font-medium text-brand-light">Trip & Dine Agent</span>
      </div>

      <div className="mt-4 max-h-[32rem] space-y-4 overflow-y-auto pr-1" aria-live="polite">
        {messages.length === 0 && (
          <div>
            <p className="text-sm text-slate-400">Tell me what you feel like, your budget and how far you'll go. I'll check each pick against your spending.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-navy-600 px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-navy-800">{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "space-y-3"}>
            <p className={`max-w-[92%] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "bg-brand text-navy-950" : "bg-navy-800 text-slate-100"}`}>{m.content}</p>
            {m.result?.handoffs && m.result.handoffs.length > 0 && (
              <div className="rounded-lg border border-navy-700 px-3 py-2 text-xs text-slate-400">
                <p className="font-medium text-slate-300">Trip agent asked the Expense agent:</p>
                <ul className="mt-1 space-y-0.5">
                  {m.result.handoffs.map((h, idx) => <li key={idx}>{h.request}: <span className="text-slate-200">{h.response}</span></li>)}
                </ul>
              </div>
            )}
            {m.result?.recommendations?.map((r) => <RecommendationCard key={r.placeId} rec={r} />)}
          </div>
        ))}
        {busy && <p className="text-sm text-slate-400">Checking places and your budget...</p>}
        <div ref={endRef} />
      </div>

      {error && <p role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}

      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="mt-4 flex gap-2">
        <label htmlFor="trip-agent-input" className="sr-only">Your request</label>
        <input id="trip-agent-input" value={input} onChange={(e) => setInput(e.target.value)} maxLength={500} className="input" placeholder="Dinner under 700 PKR within 5 km" />
        <button type="submit" disabled={busy || !input.trim()} className="btn-primary shrink-0">Ask</button>
      </form>
    </section>
  );
}
