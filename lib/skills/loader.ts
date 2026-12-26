import fs from "node:fs";
import path from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { csv, parseFrontmatter } from "@/lib/util/frontmatter";
import type { AgentId } from "@/lib/agents/types";

/**
 * Agent Skills: folders of instructions an agent loads only when a task needs them.
 *
 *   skills/<name>/SKILL.md          front matter (name, description, agents, roles, shortcut) + instructions
 *   skills/<name>/references/*.md   optional extra material, appended when the skill loads
 *
 * Progressive disclosure keeps prompts small:
 *   level 1  the catalogue (name + description) is always in the agent's system prompt;
 *   level 2  the agent calls the load_skill tool, which returns the full instructions;
 *   level 3  files under references/ come along with the instructions.
 */
export const SKILLS_DIR = path.join(process.cwd(), "skills");

export type Skill = {
  name: string;
  description: string;
  /** Sub-agents that may load this skill. */
  agents: AgentId[];
  /** Account roles that may use it. Empty means everyone. */
  roles: string[];
  shortcut?: string;
  instructions: string;
  references: { name: string; text: string }[];
};

export function listSkills(): Skill[] {
  if (!fs.existsSync(SKILLS_DIR)) return [];
  const skills: Skill[] = [];
  for (const dir of fs.readdirSync(SKILLS_DIR, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const file = path.join(SKILLS_DIR, dir.name, "SKILL.md");
    if (!fs.existsSync(file)) continue;
    const { meta, body } = parseFrontmatter(fs.readFileSync(file, "utf8"));
    if (!meta.name || !meta.description) continue; // both are required, as in the Agent Skills format
    const refDir = path.join(SKILLS_DIR, dir.name, "references");
    const references = fs.existsSync(refDir)
      ? fs.readdirSync(refDir).filter((f) => /\.(md|txt)$/i.test(f)).sort().map((f) => ({ name: f, text: fs.readFileSync(path.join(refDir, f), "utf8").trim() }))
      : [];
    skills.push({
      name: meta.name, description: meta.description, agents: csv(meta.agents) as AgentId[], roles: csv(meta.roles).map((r) => r.toUpperCase()),
      shortcut: meta.shortcut, instructions: body.trim(), references,
    });
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name));
}

export const getSkill = (name: string) => listSkills().find((s) => s.name === name) ?? null;

const allowed = (s: Skill, agent: AgentId, role: string) => s.agents.includes(agent) && (s.roles.length === 0 || s.roles.includes(role));

export const LOAD_SKILL_TOOL: Anthropic.Tool = {
  name: "load_skill",
  description: "Load the full instructions of one skill from the available skills list. Call this before doing the task the skill describes, then follow the instructions.",
  input_schema: { type: "object", properties: { name: { type: "string", description: "Skill name exactly as listed" } }, required: ["name"] },
};

/**
 * One kit per agent run: the level-1 catalogue for the system prompt, the load_skill tool, and a runner
 * that records which skills were loaded (shown as chips in the chat).
 */
export function createSkillKit(agent: AgentId, role: string, forced?: string) {
  const skills = listSkills().filter((s) => allowed(s, agent, role));
  const used: string[] = [];
  const forcedSkill = forced ? skills.find((s) => s.name === forced) : undefined;

  const prompt = skills.length
    ? [
        "You have skills: reusable instructions for specific kinds of task. Only the names and descriptions are listed here. When a request matches a skill, call load_skill with its name first and follow the instructions it returns.",
        "<available_skills>",
        ...skills.map((s) => `- ${s.name}: ${s.description}`),
        "</available_skills>",
        forcedSkill ? `The student explicitly asked for the "${forcedSkill.name}" skill. Load it first and follow it.` : "",
      ].filter(Boolean).join("\n")
    : "";

  return {
    skills,
    prompt,
    tools: skills.length ? [LOAD_SKILL_TOOL] : [],
    used,
    forced: forcedSkill?.name,
    owns: (toolName: string) => toolName === "load_skill",
    run(input: unknown): unknown {
      const name = String((input as { name?: string } | null)?.name ?? "");
      const skill = skills.find((s) => s.name === name);
      if (!skill) return { error: `No skill named "${name}". Available: ${skills.map((s) => s.name).join(", ") || "none"}.` };
      if (!used.includes(skill.name)) used.push(skill.name);
      return {
        skill: skill.name,
        instructions: [skill.instructions, ...skill.references.map((r) => `\n--- references/${r.name} ---\n${r.text}`)].join("\n"),
      };
    },
    /** For local (rule-based) mode: records that a skill's procedure was applied. */
    markUsed(name: string) {
      if (skills.some((s) => s.name === name) && !used.includes(name)) used.push(name);
    },
  };
}
export type SkillKit = ReturnType<typeof createSkillKit>;

/** Skills that can be asked for by slash command by this role (used by the orchestrator and the Skills page). */
export const skillsForRole = (role: string) => listSkills().filter((s) => s.roles.length === 0 || s.roles.includes(role));

/** Which sub-agent owns a skill, so the orchestrator can send a slash-command request to the right place. */
export const ownerOf = (skillName: string): AgentId | null => getSkill(skillName)?.agents[0] ?? null;
