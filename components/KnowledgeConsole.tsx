"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { IndexStats } from "@/lib/rag/pipeline";
import type { RetrievalResult } from "@/lib/rag/types";

const SOURCE_LABEL: Record<string, string> = { society: "Societies", event: "Events", place: "Places", guide: "Guides", upload: "Uploads" };

async function api<T>(body: unknown): Promise<T> {
  const res = await fetch("/api/knowledge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
  return data as T;
}

export default function KnowledgeConsole({ initial }: { initial: IndexStats }) {
  const [stats, setStats] = useState(initial);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<RetrievalResult | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function run<T>(label: string, fn: () => Promise<T>, then: (v: T) => void) {
    setBusy(label); setError("");
    try { then(await fn()); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(""); }
  }

  const search = (e: React.FormEvent) => { e.preventDefault(); if (query.trim().length >= 2) void run("search", () => api<RetrievalResult>({ action: "search", query }), setResult); };
  const reindex = () => void run("reindex", () => api<IndexStats>({ action: "reindex" }), (s) => { setStats(s); setResult(null); });
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    void run("add", () => api<IndexStats>({ action: "add", title, text }), (s) => { setStats(s); setTitle(""); setText(""); if (fileRef.current) fileRef.current.value = ""; });
  };
  const remove = (docId: string) => void run("delete", () => api<IndexStats>({ action: "delete", docId }), setStats);

  function onFile(f?: File) {
    if (!f) return;
    if (f.size > 60_000) { setError("Files are limited to about 60 KB of text."); return; }
    const reader = new FileReader();
    reader.onload = () => { setText(String(reader.result ?? "")); setTitle((t) => t || f.name.replace(/\.(md|txt)$/i, "").replace(/[-_]+/g, " ")); };
    reader.readAsText(f);
  }

  const steps = [
    { name: "Load", detail: `${stats.docs} documents` },
    { name: "Chunk", detail: `${stats.chunks} passages` },
    { name: "Embed", detail: stats.provider === "gemini" ? `Gemini, ${stats.dim}-d` : "Local TF-IDF" },
    { name: "Store", detail: `${stats.sizeKb} KB index` },
    { name: "Retrieve", detail: "Vector + keyword" },
    { name: "Generate", detail: "Cited answer" },
  ];

  return (
    <div className="space-y-6">
      <section className="card p-5" aria-labelledby="pipe-h">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pipe-h" className="text-base font-semibold">RAG pipeline</h2>
          <button type="button" onClick={reindex} disabled={!!busy} className="btn-ghost">{busy === "reindex" ? "Re-indexing..." : "Re-index everything"}</button>
        </div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {steps.map((s, i) => (
            <li key={s.name} className="rounded-lg border border-navy-600 bg-navy-950/40 px-3 py-2">
              <p className="text-xs text-slate-500">Step {i + 1}</p>
              <p className="text-sm font-medium text-white">{s.name}</p>
              <p className="text-xs text-slate-400">{s.detail}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-slate-400">
          Built {new Date(stats.builtAt).toLocaleString()} · {stats.words.toLocaleString()} words · model {stats.model}
        </p>
        {stats.notice && <p role="status" className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">{stats.notice}</p>}
      </section>

      <section className="card p-5" aria-labelledby="search-h">
        <h2 id="search-h" className="text-base font-semibold">Try a search</h2>
        <form onSubmit={search} className="mt-3 flex gap-2">
          <label htmlFor="kq" className="sr-only">Search the knowledge base</label>
          <input id="kq" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={300} className="input" placeholder='e.g. "where can I borrow textbooks for free?"' />
          <button type="submit" disabled={!!busy || query.trim().length < 2} className="btn-primary shrink-0">{busy === "search" ? "Searching..." : "Search"}</button>
        </form>
        {error && <p role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        {result && (
          <div className="mt-4 space-y-3" aria-live="polite">
            <p className="text-xs text-slate-400">
              {result.mode === "hybrid" ? "Hybrid search (vector + keyword)" : "Keyword-only search"} · embed {result.timings.embed} ms · search {result.timings.search} ms ·{" "}
              {result.confident ? <span className="text-emerald-300">confident match</span> : <span className="text-amber-300">no confident match, the agent would say it isn&apos;t in the knowledge base</span>}
            </p>
            {result.notice && <p className="text-xs text-amber-200">{result.notice}</p>}
            <ol className="space-y-2">
              {result.hits.map((h, i) => (
                <li key={h.chunkId} className={`rounded-lg border px-3 py-2 ${h.relevant ? "border-brand/50 bg-brand/5" : "border-navy-700"}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-white">
                      <span className="mr-1.5 font-mono text-slate-400">[{i + 1}]</span>
                      {h.url?.startsWith("/") && h.source !== "guide" && h.source !== "upload" ? <Link href={h.url} className="hover:underline">{h.title}</Link> : h.title}
                      {h.heading && h.heading !== h.title ? <span className="font-normal text-slate-400"> › {h.heading}</span> : null}
                    </p>
                    <p className="text-xs text-slate-400">{h.source} · {h.score !== null ? `similarity ${h.score.toFixed(2)} · ` : ""}keywords {Math.round(h.keyword * 100)}% · {h.relevant ? "used" : "weak"}</p>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-300">{h.text.length > 320 ? `${h.text.slice(0, 320)}...` : h.text}</p>
                </li>
              ))}
              {result.hits.length === 0 && <li className="text-sm text-slate-400">Nothing in the index shares words or meaning with that question.</li>}
            </ol>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5" aria-labelledby="add-h">
          <h2 id="add-h" className="text-base font-semibold">Add a document</h2>
          <p className="mt-1 text-xs text-slate-400">Paste text or choose a .md or .txt file. It is chunked, embedded and searchable straight away.</p>
          <form onSubmit={add} className="mt-3 space-y-3">
            <div>
              <label htmlFor="doc-title" className="label">Title</label>
              <input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="input" placeholder="Hostel quiet hours" />
            </div>
            <div>
              <label htmlFor="doc-text" className="label">Text</label>
              <textarea id="doc-text" value={text} onChange={(e) => setText(e.target.value)} rows={7} className="input" placeholder="Paste the document here. Markdown headings (# Heading) help the chunker." />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input ref={fileRef} type="file" accept=".md,.txt,text/plain,text/markdown" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-700 file:px-3 file:py-2 file:text-slate-200" aria-label="Load a text file" />
              <button type="submit" disabled={!!busy || !title.trim() || text.trim().length < 40} className="btn-primary ml-auto">{busy === "add" ? "Indexing..." : "Add to knowledge base"}</button>
            </div>
          </form>
        </section>

        <section className="card p-5" aria-labelledby="docs-h">
          <h2 id="docs-h" className="text-base font-semibold">Indexed sources</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {Object.entries(stats.bySource).map(([k, v]) => (
              <li key={k} className="rounded-full border border-navy-600 px-2.5 py-1 text-xs text-slate-300">{SOURCE_LABEL[k] ?? k}: {v.docs} docs, {v.chunks} passages</li>
            ))}
          </ul>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-slate-200">Guides and uploads ({stats.docList.filter((d) => d.source === "guide" || d.source === "upload").length})</summary>
            <ul className="mt-2 divide-y divide-navy-700">
              {stats.docList.filter((d) => d.source === "guide" || d.source === "upload").map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate text-slate-200">{d.title} <span className="text-xs text-slate-500">· {d.source} · {d.chunks} passages</span></span>
                  {d.source === "upload" && <button type="button" onClick={() => remove(d.id)} disabled={!!busy} className="shrink-0 text-xs text-red-300 hover:underline">Delete</button>}
                </li>
              ))}
              {stats.docList.every((d) => d.source !== "guide" && d.source !== "upload") && <li className="py-2 text-sm text-slate-400">None yet.</li>}
            </ul>
          </details>
          <p className="mt-4 text-xs text-slate-400">Societies, events and places are read from the database and re-indexed automatically when they change. Files in the <code>knowledge/</code> folder are indexed too.</p>
        </section>
      </div>
    </div>
  );
}
