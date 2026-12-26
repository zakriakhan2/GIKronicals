import { chunkDocument } from "./chunker";
import { loadDocs } from "./corpus";
import { GEMINI_DIM, buildLocalModel, embedDocumentsGemini, geminiConfigured } from "./embeddings";
import { retrieve, type RetrieveOptions } from "./retriever";
import { indexFileSize, readIndex, writeIndex } from "./store";
import { wordCount } from "./text";
import type { KChunk, KDoc, RetrievalResult, VectorIndex } from "./types";

/**
 * RAG pipeline, end to end:
 *
 *   LOAD (corpus.ts)  ->  CHUNK (chunker.ts)  ->  EMBED (embeddings.ts)  ->  STORE (store.ts)
 *   ->  RETRIEVE (retriever.ts)  ->  AUGMENT + GENERATE (agents/knowledge-agent.ts)
 *
 * ensureIndex() keeps the store in step with the database and the knowledge folder. With Gemini it is
 * incremental: only new or changed documents are re-embedded.
 */

const CHECK_EVERY_MS = 15_000;
const GEMINI_RETRY_AFTER_MS = 5 * 60_000;

let lastCheck = 0;
let building: Promise<VectorIndex> | null = null;
let geminiBlockedUntil = 0;
let geminiNotice: string | undefined;

type Prepared = { doc: KDoc; pieces: { heading: string; text: string; embedText: string }[] };

function prepare(doc: KDoc): Prepared {
  // Each chunk is embedded with its document title and heading in front, so "Book Bank" still points at IEEE.
  const pieces = chunkDocument(doc.text).map((p) => ({
    ...p,
    embedText: [doc.title, p.heading && p.heading !== doc.title ? p.heading : "", p.text].filter(Boolean).join(". "),
  }));
  return { doc, pieces: pieces.length ? pieces : [{ heading: "", text: doc.text, embedText: `${doc.title}. ${doc.text}` }] };
}

const meta = (p: Prepared) => ({ id: p.doc.id, title: p.doc.title, source: p.doc.source, url: p.doc.url, hash: p.doc.hash, chunks: p.pieces.length, words: wordCount(p.doc.text) });
const chunkBase = (p: Prepared, i: number): KChunk => ({
  id: `${p.doc.id}#${i}`, docId: p.doc.id, docTitle: p.doc.title, source: p.doc.source, url: p.doc.url,
  heading: p.pieces[i].heading, text: p.pieces[i].text,
});

function buildLocal(prepared: Prepared[], notice?: string): VectorIndex {
  const all = prepared.flatMap((p) => p.pieces.map((_, i) => ({ p, i })));
  const model = buildLocalModel(all.map(({ p, i }) => p.pieces[i].embedText));
  const chunks = all.map(({ p, i }, k) => ({ ...chunkBase(p, i), sparse: model.vectors[k] }));
  return { version: 2, provider: "local-tfidf", model: "tfidf-uni-bigram", dim: model.vocab.length, builtAt: new Date().toISOString(), vocab: model.vocab, idf: model.idf, docs: prepared.map(meta), chunks, notice };
}

async function buildGemini(prepared: Prepared[], previous: VectorIndex | null): Promise<VectorIndex> {
  const prevByDoc = new Map<string, KChunk[]>();
  const prevHash = new Map((previous?.docs ?? []).map((d) => [d.id, d.hash]));
  if (previous?.provider === "gemini") for (const c of previous.chunks) prevByDoc.set(c.docId, [...(prevByDoc.get(c.docId) ?? []), c]);

  const reused: KChunk[] = [];
  const fresh: { p: Prepared; i: number }[] = [];
  for (const p of prepared) {
    const kept = prevHash.get(p.doc.id) === p.doc.hash ? prevByDoc.get(p.doc.id) : undefined;
    if (kept?.length === p.pieces.length) reused.push(...kept);
    else p.pieces.forEach((_, i) => fresh.push({ p, i }));
  }
  let model = previous?.model ?? "gemini-embedding-001";
  const created: KChunk[] = [];
  if (fresh.length) {
    const res = await embedDocumentsGemini(fresh.map(({ p, i }) => p.pieces[i].embedText));
    model = res.model;
    fresh.forEach(({ p, i }, k) => created.push({ ...chunkBase(p, i), vector: res.vectors[k] }));
  }
  const order = new Map(prepared.map((p, i) => [p.doc.id, i]));
  const chunks = [...reused, ...created].sort((a, b) => (order.get(a.docId) ?? 0) - (order.get(b.docId) ?? 0) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  return { version: 2, provider: "gemini", model, dim: GEMINI_DIM, builtAt: new Date().toISOString(), docs: prepared.map(meta), chunks };
}

async function sync(force: boolean): Promise<VectorIndex> {
  const docs = await loadDocs();
  const prepared = docs.map(prepare);
  const existing = readIndex();

  const unchanged = !!existing && existing.docs.length === docs.length && docs.every((d, i) => existing.docs[i]?.id === d.id && existing.docs[i]?.hash === d.hash);
  const wantGemini = geminiConfigured() && Date.now() >= geminiBlockedUntil;
  const providerOk = !!existing && (existing.provider === "gemini") === geminiConfigured();
  if (!force && unchanged && (providerOk || !wantGemini)) return existing!;

  let index: VectorIndex;
  if (wantGemini) {
    try {
      index = await buildGemini(prepared, force ? null : existing);
      geminiNotice = undefined;
    } catch (e) {
      const status = (e as { status?: number }).status;
      geminiBlockedUntil = Date.now() + GEMINI_RETRY_AFTER_MS;
      geminiNotice = `Gemini embeddings unavailable${status ? ` (HTTP ${status})` : ""}; using local TF-IDF embeddings. Will retry in a few minutes.`;
      console.error("[rag] Gemini embedding failed, falling back to local:", e);
      index = buildLocal(prepared, geminiNotice);
    }
  } else {
    index = buildLocal(prepared, geminiConfigured() ? geminiNotice : undefined);
  }
  writeIndex(index);
  return index;
}

/** Forces the next search to re-check the documents (called after an upload or delete). */
export function markStale() { lastCheck = 0; }

/** Makes sure the vector store matches the current documents. Safe to call before every search. */
export async function ensureIndex(force = false): Promise<VectorIndex> {
  if (building) return building;
  const existing = readIndex();
  if (!force && existing && Date.now() - lastCheck < CHECK_EVERY_MS) return existing;
  building = sync(force).finally(() => { building = null; lastCheck = Date.now(); });
  return building;
}

export async function searchKnowledge(query: string, opts: RetrieveOptions = {}): Promise<RetrievalResult> {
  const t0 = Date.now();
  const index = await ensureIndex();
  const syncMs = Date.now() - t0;
  const r = await retrieve(index, query, opts);
  return {
    query, provider: index.provider, mode: r.mode, hits: r.hits, confident: r.hits.some((h) => h.relevant),
    timings: { sync: syncMs, embed: r.embedMs, search: r.searchMs },
    notice: [index.notice, r.notice].filter(Boolean).join(" ") || undefined,
  };
}

export type IndexStats = {
  provider: VectorIndex["provider"]; model: string; dim: number; builtAt: string; docs: number; chunks: number; words: number; sizeKb: number;
  bySource: Record<string, { docs: number; chunks: number }>; docList: VectorIndex["docs"]; notice?: string;
};

export async function getIndexStats(force = false): Promise<IndexStats> {
  const idx = await ensureIndex(force);
  const bySource: IndexStats["bySource"] = {};
  for (const d of idx.docs) {
    const s = (bySource[d.source] ??= { docs: 0, chunks: 0 });
    s.docs++;
    s.chunks += d.chunks;
  }
  return {
    provider: idx.provider, model: idx.model, dim: idx.dim, builtAt: idx.builtAt, docs: idx.docs.length, chunks: idx.chunks.length,
    words: idx.docs.reduce((n, d) => n + d.words, 0), sizeKb: Math.round(indexFileSize() / 1024), bySource, docList: idx.docs, notice: idx.notice,
  };
}

/** Context block handed to the language model: numbered passages it can cite as [n]. */
export function formatContext(hits: RetrievalResult["hits"]): string {
  return hits.map((h, i) => `[${i + 1}] ${h.title}${h.heading && h.heading !== h.title ? ` > ${h.heading}` : ""}\n${h.text}`).join("\n\n");
}
