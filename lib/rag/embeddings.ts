import { GoogleGenAI } from "@google/genai";
import { tokenize } from "./text";

/**
 * Embedding step of the RAG pipeline. Two providers, same interface:
 *
 *  - gemini: dense 768-dimension vectors from Google's embedding model (needs GEMINI_API_KEY).
 *  - local-tfidf: sparse TF-IDF vectors over words and word pairs. No network, no key, so the
 *    pipeline always runs. It matches on shared vocabulary rather than meaning.
 */

// ------------------------------------------------------------------ shared maths

export function normalize(v: number[]): number[] {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map((x) => Math.round((x / n) * 1e5) / 1e5);
}

export function cosineDense(a: number[], b: number[]): number {
  let dot = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return dot; // vectors are stored L2-normalised
}

export function cosineSparse(a: [number, number][], b: [number, number][]): number {
  let i = 0, j = 0, dot = 0;
  while (i < a.length && j < b.length) {
    if (a[i][0] === b[j][0]) dot += a[i++][1] * b[j++][1];
    else if (a[i][0] < b[j][0]) i++;
    else j++;
  }
  return dot;
}

// ------------------------------------------------------------------ local TF-IDF

/** Unigrams plus adjacent word pairs, so "book bank" can beat "bank" alone. */
export function localFeatures(text: string): Map<string, number> {
  const toks = tokenize(text);
  const counts = new Map<string, number>();
  const add = (f: string) => counts.set(f, (counts.get(f) ?? 0) + 1);
  toks.forEach((t, i) => {
    add(t);
    if (i + 1 < toks.length) add(`${t} ${toks[i + 1]}`);
  });
  return counts;
}

export function buildLocalModel(texts: string[]): { vocab: string[]; idf: number[]; vectors: [number, number][][] } {
  const featureSets = texts.map(localFeatures);
  const df = new Map<string, number>();
  for (const f of featureSets) for (const k of f.keys()) df.set(k, (df.get(k) ?? 0) + 1);
  const vocab = [...df.keys()].sort();
  const index = new Map(vocab.map((t, i) => [t, i]));
  const N = texts.length;
  const idf = vocab.map((t) => Math.log(1 + (N + 1) / ((df.get(t) ?? 0) + 0.5)));
  const vectors = featureSets.map((f) => toSparse(f, index, idf));
  return { vocab, idf, vectors };
}

function toSparse(features: Map<string, number>, index: Map<string, number>, idf: number[]): [number, number][] {
  const pairs: [number, number][] = [];
  for (const [term, tf] of features) {
    const i = index.get(term);
    if (i !== undefined) pairs.push([i, (1 + Math.log(tf)) * idf[i]]);
  }
  pairs.sort((a, b) => a[0] - b[0]);
  const norm = Math.sqrt(pairs.reduce((s, [, w]) => s + w * w, 0)) || 1;
  return pairs.map(([i, w]) => [i, Math.round((w / norm) * 1e5) / 1e5]);
}

export function embedQueryLocal(text: string, vocab: string[], idf: number[]): [number, number][] {
  const index = new Map(vocab.map((t, i) => [t, i]));
  return toSparse(localFeatures(text), index, idf);
}

// ------------------------------------------------------------------ Gemini

export const GEMINI_DIM = 768;
const embeddingModels = () =>
  [...new Set([process.env.GEMINI_EMBEDDING_MODEL?.trim(), "gemini-embedding-001", "text-embedding-004"].filter(Boolean) as string[])];
let workingModel: string | null = null;

const looksReal = (v?: string) => !!v && v.trim().length >= 20 && !/\s/.test(v.trim()) && !/your|here|example|xxx|placeholder/i.test(v);
export const geminiConfigured = () => looksReal(process.env.GEMINI_API_KEY);

async function embedBatch(ai: GoogleGenAI, texts: string[], taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY"): Promise<{ model: string; vectors: number[][] }> {
  let lastError: unknown;
  for (const model of workingModel ? [workingModel] : embeddingModels()) {
    try {
      const res = await ai.models.embedContent({ model, contents: texts, config: { taskType, outputDimensionality: GEMINI_DIM } });
      const vectors = (res.embeddings ?? []).map((e) => normalize(e.values ?? []));
      if (vectors.length !== texts.length || vectors.some((v) => v.length === 0)) throw new Error("Embedding response was incomplete.");
      workingModel = model;
      return { model, vectors };
    } catch (e) {
      lastError = e;
      if ((e as { status?: number }).status !== 404) throw e; // only a missing model name is worth retrying
    }
  }
  throw lastError;
}

export async function embedDocumentsGemini(texts: string[]): Promise<{ model: string; vectors: number[][] }> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim(), httpOptions: { timeout: 20_000 } });
  const out: number[][] = [];
  let model = workingModel ?? embeddingModels()[0];
  for (let i = 0; i < texts.length; i += 50) {
    const r = await embedBatch(ai, texts.slice(i, i + 50), "RETRIEVAL_DOCUMENT");
    model = r.model;
    out.push(...r.vectors);
  }
  return { model, vectors: out };
}

export async function embedQueryGemini(text: string): Promise<number[]> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim(), httpOptions: { timeout: 20_000 } });
  return (await embedBatch(ai, [text], "RETRIEVAL_QUERY")).vectors[0];
}
