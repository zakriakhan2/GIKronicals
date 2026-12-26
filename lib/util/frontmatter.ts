/**
 * Tiny front-matter parser shared by the knowledge base and the skills loader.
 *
 *   ---
 *   name: weekly-digest
 *   agents: orchestrator, societies-events
 *   ---
 *   Body text...
 *
 * Only flat `key: value` pairs are supported, which is all either feature needs.
 */
export function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (!m) return { meta: {}, body: text };
  const meta: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line.trim());
    if (kv) meta[kv[1].toLowerCase()] = kv[2].trim().replace(/^["']|["']$/g, "");
  }
  return { meta, body: text.slice(m[0].length) };
}

export const csv = (value?: string): string[] =>
  (value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
