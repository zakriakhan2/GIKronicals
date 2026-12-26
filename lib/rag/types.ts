/** Where a knowledge document came from. */
export type DocSource = "society" | "event" | "place" | "guide" | "upload";

/** One document before chunking. Built from the database, from knowledge/*.md, or from an upload. */
export type KDoc = { id: string; title: string; source: DocSource; url?: string; text: string; hash: string };

/** A passage of a document plus its vector. Dense vectors come from Gemini, sparse ones from the local TF-IDF embedder. */
export type KChunk = {
  id: string;
  docId: string;
  docTitle: string;
  source: DocSource;
  url?: string;
  heading: string;
  text: string;
  /** Dense embedding (Gemini). */
  vector?: number[];
  /** Sparse TF-IDF embedding as [vocabIndex, weight] pairs (local provider). */
  sparse?: [number, number][];
};

export type IndexDocMeta = { id: string; title: string; source: DocSource; url?: string; hash: string; chunks: number; words: number };

export type VectorIndex = {
  version: 2;
  /** "gemini" or "local-tfidf". A provider change triggers a full re-index. */
  provider: "gemini" | "local-tfidf";
  model: string;
  dim: number;
  builtAt: string;
  /** Local provider only: vocabulary and inverse document frequencies. */
  vocab?: string[];
  idf?: number[];
  docs: IndexDocMeta[];
  chunks: KChunk[];
  /** Why the preferred provider was not used, if that happened. */
  notice?: string;
};

export type Hit = {
  chunkId: string;
  docId: string;
  title: string;
  source: DocSource;
  url?: string;
  heading: string;
  text: string;
  /** Cosine similarity between query and chunk vectors, or null when only keyword search ran. */
  score: number | null;
  /** Share of the query's meaningful words found in the chunk (0 to 1). */
  keyword: number;
  /** Reciprocal-rank-fusion score of the vector and keyword rankings. */
  fused: number;
  /** True when the hit is strong enough to answer from. */
  relevant: boolean;
};

export type RetrievalResult = {
  query: string;
  provider: VectorIndex["provider"];
  mode: "hybrid" | "keyword-only";
  hits: Hit[];
  confident: boolean;
  /** Milliseconds spent per stage, shown on the Knowledge page. */
  timings: { sync: number; embed: number; search: number };
  notice?: string;
};
