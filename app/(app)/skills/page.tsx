import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { Icon } from "@/components/Icon";
import { skillsForRole } from "@/lib/skills/loader";
import { SKILL_SHORTCUTS } from "@/lib/skills/shortcuts";
import { AGENT_META } from "@/components/AgentBadge";

export const metadata: Metadata = { title: "Skills" };
export const dynamic = "force-dynamic";

export default async function SkillsPage() {
  const user = await requireUser();
  const skills = skillsForRole(user.role);
  const command = (name: string) => SKILL_SHORTCUTS.find((k) => k.skill === name)?.command;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Skills</h1>
        <p className="mt-1 text-slate-400">A skill is a folder with a <code>SKILL.md</code> file: reusable instructions an agent loads only when a task needs them. Add a folder under <code>skills/</code> and it appears here and in the agents on the next request.</p>
      </header>

      <section className="card p-5" aria-labelledby="how-h">
        <h2 id="how-h" className="text-base font-semibold">How skills are loaded</h2>
        <ol className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            ["1. Catalogue", "Only each skill's name and one-line description sit in the agent's prompt, so the prompt stays small."],
            ["2. Load on demand", "When a request matches, the agent calls the load_skill tool and receives the full instructions."],
            ["3. References", "Files in a skill's references/ folder come along with the instructions, for example saving tips."],
          ].map(([h, t]) => (
            <li key={h} className="rounded-lg border border-navy-600 bg-navy-950/40 p-3">
              <p className="text-sm font-medium text-white">{h}</p>
              <p className="mt-1 text-xs text-slate-400">{t}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-slate-400">Run one directly from the chat with a slash command, or just ask in plain words and the agent picks it. The chat shows a &ldquo;Skill used&rdquo; chip when one was loaded.</p>
      </section>

      <ul className="space-y-4">
        {skills.map((s) => {
          const owner = s.agents[0];
          const meta = owner ? AGENT_META[owner] : null;
          return (
            <li key={s.name} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-semibold"><Icon name="wand" size={18} className="text-[#C4A1FF]" /> {s.name}</h3>
                  <p className="mt-1 max-w-3xl text-sm text-slate-300">{s.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {command(s.name) && <span className="rounded-full border border-[#C4A1FF]/40 bg-[#C4A1FF]/10 px-2.5 py-1 font-mono text-[#C4A1FF]">{command(s.name)}</span>}
                  {meta && <span className="rounded-full border px-2.5 py-1" style={{ borderColor: `${meta.color}66`, color: meta.color }}>{meta.label} agent</span>}
                  {s.roles.length > 0 && <span className="rounded-full border border-navy-600 px-2.5 py-1 text-slate-300">{s.roles.join(", ").toLowerCase()} accounts</span>}
                </div>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-medium text-slate-200">View SKILL.md instructions{s.references.length ? ` and ${s.references.length} reference file` : ""}</summary>
                <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-navy-950/60 p-3 text-xs leading-relaxed text-slate-300">{s.instructions}</pre>
                {s.references.map((r) => (
                  <div key={r.name} className="mt-2">
                    <p className="text-xs font-medium text-slate-400">references/{r.name}</p>
                    <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-navy-950/60 p-3 text-xs leading-relaxed text-slate-300">{r.text}</pre>
                  </div>
                ))}
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
