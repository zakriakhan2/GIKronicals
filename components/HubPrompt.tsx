import Link from "next/link";
import { Icon } from "./Icon";
import type { Role } from "@/lib/constants";

const STUDENT = ["What events are happening this week?", "Suggest a dinner spot under 700 PKR", "How much have I spent this week?"];
const SOCIETY = ["What events are happening this week?", "Tell me about the Science Society"];

/** Dashboard entry point to the Command Hub. Submitting opens /hub and sends the question. */
export default function HubPrompt({ role }: { role: Role }) {
  const chips = role === "STUDENT" ? STUDENT : SOCIETY;
  return (
    <section className="card border-brand/40 p-5" aria-labelledby="hub-prompt-h">
      <h2 id="hub-prompt-h" className="flex items-center gap-2 text-base font-semibold"><Icon name="spark" size={18} className="text-brand-light" /> Ask Gikronicles</h2>
      <p className="mt-1 text-sm text-slate-400">One question can use several agents: events, spending and trip planning together.</p>
      <form action="/hub" method="get" className="mt-4 flex gap-2">
        <label htmlFor="hub-q" className="sr-only">Your question</label>
        <input id="hub-q" name="q" required maxLength={600} className="input" placeholder="Events this week, and a dinner spot under 700 PKR?" />
        <button type="submit" className="btn-primary shrink-0">Ask</button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {chips.map((c) => (
          <Link key={c} href={`/hub?q=${encodeURIComponent(c)}`} className="rounded-full border border-navy-600 px-3 py-1.5 text-xs text-slate-200 hover:bg-navy-800">{c}</Link>
        ))}
      </div>
    </section>
  );
}
