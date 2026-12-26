import fs from "node:fs";
import path from "node:path";
import type { VectorIndex } from "./types";

/**
 * Vector store: one JSON file (.rag/index.json). A few hundred chunks do not need a vector database,
 * and a plain file keeps the project runnable with no extra service. Swap this module to move to
 * pgvector, Chroma or similar. Nothing else touches the file.
 */
const FILE = path.join(process.cwd(), ".rag", "index.json");

let cache: { mtimeMs: number; index: VectorIndex } | null = null;

export function readIndex(): VectorIndex | null {
  try {
    const stat = fs.statSync(FILE);
    if (cache && cache.mtimeMs === stat.mtimeMs) return cache.index;
    const index = JSON.parse(fs.readFileSync(FILE, "utf8")) as VectorIndex;
    if (index.version !== 2) return null;
    cache = { mtimeMs: stat.mtimeMs, index };
    return index;
  } catch {
    return null;
  }
}

export function writeIndex(index: VectorIndex): void {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(index), "utf8");
  fs.renameSync(tmp, FILE); // atomic swap, so a reader never sees a half-written file
  cache = { mtimeMs: fs.statSync(FILE).mtimeMs, index };
}

export function indexFileSize(): number {
  try { return fs.statSync(FILE).size; } catch { return 0; }
}
