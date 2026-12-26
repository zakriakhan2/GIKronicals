import { cosineDense, cosineSparse, embedQueryGemini, embedQueryLocal } from "./embeddings";
import { tokenize } from "./text";
import type { Hit, KChunk, VectorIndex } from "./types";

/** Minimum cosine similarity for a hit to count as an answer. Override with RAG_MIN_SCORE. */
const MIN_COSINE = { gemini: 0.58, "local-tfidf": 0.12 } as const;
const RRF_K = 60;

// ------------------------------------------------------------------ BM25 keyword index (rebuilt when the index changes)

type Bm25 = { builtAt: string; docs: { tf: Map<string, number>; len: number }[]; df: Map<string, number>; avg: number };
let bm25Cache: Bm25 | null = null;

const chunkText = (c: KChunk) => `${c.docTitle} ${c.heading} ${c.text}`;

function bm25For(index: VectorIndex): Bm25 {
  if (bm25Cache && bm25Cache.builtAt === index.builtAt) return bm25Cache;
  const df = new Map<string, number>();
  const docs = index.chunks.map((c) => {
    const toks = tokenize(chunkText(c));
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    return { tf, len: toks.length };
  });
  bm25Cache = { builtAt: index.builtAt, docs, df, avg: docs.reduce((s, d) => s + d.len, 0) / Math.max(docs.length, 1) };
  return bm25Cache;
}

function bm25Scores(index: VectorIndex, queryTerms: string[]): number[] {
  const b = bm25For(index);
  const N = b.docs.length;
  const k1 = 1.4, bb = 0.75;
  return b.docs.map((d) => {
    let s = 0;
    for (const t of queryTerms) {
      const f = d.tf.get(t);
      if (!f) continue;
      const n = b.df.get(t) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - bb + (bb * d.len) / (b.avg || 1))));
    }
    return s;
  });
}

// ------------------------------------------------------------------ hybrid retrieval

export type RetrieveOptions = { topK?: number; source?: string };

/**
 * RETRIEVE step: embed the query, score every chunk by vector similarity and by BM25 keywords,
 * fuse the two rankings with reciprocal rank fusion, then keep the best chunks (at most two per document).
 */
export async function retrieve(index: VectorIndex, query: string, { topK = 5, source }: RetrieveOptions = {}) {
  const t0 = Date.now();
  const terms = [...new Set(tokenize(query))];

  // Embed the query. A failure (rate limit, network) degrades to keyword-only search instead of failing.
  let qDense: number[] | null = null;
  let qSparse: [number, number][] | null = null;
  let embedFailure: string | undefined;
  if (index.provider === "gemini") {
    try { qDense = await embedQueryGemini(query); }
    catch (e) { const st = (e as { status?: number }).status; embedFailure = st ? `HTTP ${st}` : "network error"; }
  } else if (index.vocab && index.idf) {
    qSparse = embedQueryLocal(query, index.vocab, index.idf);
  }
  const embedMs = Date.now() - t0;

  const t1 = Date.now();
  const candidates = index.chunks.map((c, i) => ({ c, i })).filter(({ c }) => !source || c.source === source);
  const lexical = bm25Scores(index, terms);
  const cosines = candidates.map(({ c }) =>
    qDense && c.vector ? cosineDense(qDense, c.vector) : qSparse && c.sparse ? cosineSparse(qSparse, c.sparse) : null);
  const haveVectors = cosines.some((x) => x !== null);

  const rank = (values: (number | null)[]) => {
    const order = values.map((v, k) => ({ v, k })).filter((x) => x.v !== null && x.v > 0).sort((a, b) => (b.v as number) - (a.v as number));
    const ranks = new Map<number, number>();
    order.forEach((x, r) => ranks.set(x.k, r + 1));
    return ranks;
  };
  const vecRank = rank(cosines);
  const lexRank = rank(candidates.map(({ i }) => lexical[i]));

  const minCos = Number(process.env.RAG_MIN_SCORE) || MIN_COSINE[index.provider];
  // Rarity-weighted keyword coverage: a query word found in few chunks counts for more, and a query word that
  // appears nowhere in the corpus ("biryani", "bitcoin") counts for the most, because it signals an off-topic question.
  const b = bm25For(index);
  const N = Math.max(b.docs.length, 1);
  const weight = (t: string) => Math.log(1 + (N + 0.5) / ((b.df.get(t) ?? 0) + 0.5));
  const totalWeight = terms.reduce((sum, t) => sum + weight(t), 0) || 1;
  const dense = index.provider === "gemini";

  const scored: Hit[] = candidates.map(({ c }, k) => {
    const chunkTokens = new Set(tokenize(chunkText(c)));
    const keyword = terms.reduce((sum, t) => sum + (chunkTokens.has(t) ? weight(t) : 0), 0) / totalWeight;
    const score = cosines[k];
    const fused = (vecRank.has(k) ? 1 / (RRF_K + (vecRank.get(k) as number)) : 0) + (lexRank.has(k) ? 1 / (RRF_K + (lexRank.get(k) as number)) : 0);
    // Local TF-IDF only sees shared words, so it needs real keyword support. Dense embeddings can also match on
    // meaning alone, so a very strong vector score is enough. With no vector score (keyword-only fallback), require most of the query.
    const relevant = score === null
      ? keyword >= 0.6 && terms.length >= 2
      : dense
        ? (score >= minCos && keyword >= 0.1) || score >= minCos * 1.25
        : score >= minCos && keyword >= 0.45;
    return {
      chunkId: c.id, docId: c.docId, title: c.docTitle, source: c.source, url: c.url, heading: c.heading, text: c.text,
      score: score === null ? null : Math.round(score * 1000) / 1000, keyword: Math.round(keyword * 100) / 100,
      fused: Math.round(fused * 10000) / 10000, relevant,
    };
  }).filter((h) => h.fused > 0).sort((a, b) => b.fused - a.fused);

  const perDoc = new Map<string, number>();
  const hits: Hit[] = [];
  for (const h of scored) {
    if ((perDoc.get(h.docId) ?? 0) >= 2) continue;
    perDoc.set(h.docId, (perDoc.get(h.docId) ?? 0) + 1);
    hits.push(h);
    if (hits.length >= topK) break;
  }
  return {
    hits, mode: (haveVectors ? "hybrid" : "keyword-only") as "hybrid" | "keyword-only",
    embedMs, searchMs: Date.now() - t1, notice: embedFailure ? `Query embedding failed (${embedFailure}); used keyword search only.` : undefined,
  };
}
