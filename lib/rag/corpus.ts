import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db";
import { EVENT_CATEGORY_LABELS, SOCIETY_CATEGORY_LABELS, type EventCategory, type SocietyCategory } from "@/lib/constants";
import { formatEventFull, formatPKR, parsePastEditions } from "@/lib/utils";
import { parseFrontmatter } from "@/lib/util/frontmatter";
import type { DocSource, KDoc } from "./types";

/** Folder of hand-written guides. Everything in knowledge/ and knowledge/uploads/ (.md or .txt) is indexed. */
export const KNOWLEDGE_DIR = path.join(process.cwd(), "knowledge");
export const UPLOAD_DIR = path.join(KNOWLEDGE_DIR, "uploads");

const hash = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 16);
const doc = (id: string, title: string, source: DocSource, text: string, url?: string): KDoc => ({ id, title, source, url, text, hash: hash(`${title}\n${text}`) });

/** Step 1 of the pipeline: LOAD. Collects every document the assistant may answer from. */
export async function loadDocs(): Promise<KDoc[]> {
  const [societies, events, places] = await Promise.all([
    prisma.society.findMany({ orderBy: { name: "asc" } }),
    prisma.event.findMany({ include: { society: true }, orderBy: { startsAt: "asc" } }),
    prisma.place.findMany({ orderBy: { name: "asc" } }),
  ]);
  const docs: KDoc[] = [];

  for (const s of societies) {
    const flagships = s.flagships ? s.flagships.split(",").map((x) => x.trim()).filter(Boolean) : [];
    docs.push(doc(`society:${s.id}`, `${s.name} (${s.shortName})`, "society", [
      `Society: ${s.name} (${s.shortName}).`,
      `Type: ${SOCIETY_CATEGORY_LABELS[s.category as SocietyCategory] ?? s.category}.${s.affiliation ? ` Affiliated with ${s.affiliation}.` : ""}`,
      s.background,
      flagships.length ? `Flagship initiatives: ${flagships.join("; ")}.` : "",
    ].filter(Boolean).join("\n")));
  }

  for (const e of events) {
    const past = parsePastEditions(e.pastEditions);
    docs.push(doc(`event:${e.id}`, e.title, "event", [
      `Event: ${e.title}.`,
      `Hosted by ${e.society.name} (${e.society.shortName}).`,
      `When: ${formatEventFull(e.startsAt)}${e.endsAt ? ` to ${formatEventFull(e.endsAt)}` : ""}.`,
      `Where: ${e.venue}.`,
      `Category: ${EVENT_CATEGORY_LABELS[e.category as EventCategory] ?? e.category}.`,
      e.description,
      past.length ? `Past editions:\n${past.map((p) => `- ${p.when}: ${p.summary}`).join("\n")}` : "",
    ].filter(Boolean).join("\n"), `/events/${e.id}`));
  }

  for (const p of places) {
    docs.push(doc(`place:${p.id}`, p.name, "place", [
      `Place: ${p.name} (${p.kind === "DINE" ? "place to eat" : "trip destination"}).`,
      `Category: ${p.category}. Location: ${p.location}. About ${p.distanceKm} km from campus.`,
      p.description,
      `Typical cost ${formatPKR(p.avgCost)} per person (range ${formatPKR(p.minCost)} to ${formatPKR(p.maxCost)}).`,
      p.durationMinutes ? `Typical time on site: ${p.durationMinutes} minutes.` : "",
      p.tags ? `Tags: ${p.tags}.` : "",
    ].filter(Boolean).join("\n")));
  }

  docs.push(...loadFileDocs());
  return docs;
}

function loadFileDocs(): KDoc[] {
  const out: KDoc[] = [];
  for (const [dir, source] of [[KNOWLEDGE_DIR, "guide"], [UPLOAD_DIR, "upload"]] as const) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).sort()) {
      if (!/\.(md|txt)$/i.test(file) || /^readme\./i.test(file)) continue;
      const full = path.join(dir, file);
      if (!fs.statSync(full).isFile()) continue;
      const { meta, body } = parseFrontmatter(fs.readFileSync(full, "utf8"));
      const heading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim();
      const title = meta.title || heading || file.replace(/\.(md|txt)$/i, "").replace(/[-_]+/g, " ");
      const id = `${source}:${file}`;
      out.push(doc(id, title, source, body.trim(), `/knowledge?doc=${encodeURIComponent(id)}`));
    }
  }
  return out;
}

/** Saves a pasted or uploaded document into knowledge/uploads/ so the next sync indexes it. */
export function saveUpload(title: string, text: string, addedBy: string): string {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "document";
  const file = `${slug}-${Date.now().toString(36)}.md`;
  const body = `---\ntitle: ${title.replace(/\n/g, " ")}\nadded_by: ${addedBy.replace(/\n/g, " ")}\nadded_at: ${new Date().toISOString()}\n---\n${text.trim()}\n`;
  fs.writeFileSync(path.join(UPLOAD_DIR, file), body, "utf8");
  return `upload:${file}`;
}

export function deleteUpload(docId: string): boolean {
  const m = /^upload:([A-Za-z0-9._-]+)$/.exec(docId);
  if (!m) return false;
  const full = path.join(UPLOAD_DIR, m[1]);
  if (!fs.existsSync(full)) return false;
  fs.unlinkSync(full);
  return true;
}
