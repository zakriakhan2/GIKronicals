import { sentences, wordCount } from "./text";

export type RawChunk = { heading: string; text: string };

type Options = { maxWords?: number; overlapWords?: number; minWords?: number };

/**
 * Heading-aware chunking.
 *
 * 1. Split a document into sections at Markdown headings, remembering the heading text.
 * 2. Pack paragraphs into chunks of up to `maxWords`, never mixing sections.
 * 3. A paragraph longer than the limit is split at sentence boundaries.
 * 4. Consecutive chunks of one section share `overlapWords` words so an answer that straddles
 *    a boundary can still be found.
 * 5. A tiny trailing chunk is merged into the previous one.
 */
export function chunkDocument(text: string, { maxWords = 110, overlapWords = 18, minWords = 14 }: Options = {}): RawChunk[] {
  const sections: { heading: string; paragraphs: string[] }[] = [];
  let current = { heading: "", paragraphs: [] as string[] };
  let buffer: string[] = [];

  const flushParagraph = () => {
    const p = buffer.join(" ").replace(/\s+/g, " ").trim();
    if (p) current.paragraphs.push(p);
    buffer = [];
  };
  const flushSection = () => {
    flushParagraph();
    if (current.paragraphs.length) sections.push(current);
  };

  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const h = /^#{1,4}\s+(.*)$/.exec(line);
    if (h) {
      flushSection();
      current = { heading: h[1].trim(), paragraphs: [] };
    } else if (!line.trim()) {
      flushParagraph();
    } else {
      // Keep list items as separate paragraphs so a long list can be split between items.
      if (/^\s*([-*]|\d+[.)])\s+/.test(line)) flushParagraph();
      buffer.push(line.trim());
    }
  }
  flushSection();

  const out: RawChunk[] = [];
  for (const section of sections) {
    const pieces = section.paragraphs.flatMap((p) => (wordCount(p) > maxWords ? splitLong(p, maxWords) : [p]));
    const sectionStart = out.length;
    let chunk: string[] = [];
    let words = 0;
    let fresh = 0; // pieces in `chunk` that are not just the carried-over overlap

    const emit = () => {
      out.push({ heading: section.heading, text: chunk.join("\n") });
      const tail = chunk.join(" ").split(/\s+/).slice(-overlapWords).join(" ");
      chunk = overlapWords > 0 && wordCount(tail) >= 6 ? [tail] : [];
      words = wordCount(chunk.join(" "));
      fresh = 0;
    };

    for (const piece of pieces) {
      const w = wordCount(piece);
      if (fresh > 0 && words + w > maxWords) emit();
      chunk.push(piece);
      words += w;
      fresh++;
    }
    if (fresh > 0) {
      const last = chunk.join("\n");
      const prev = out[out.length - 1];
      if (prev && out.length > sectionStart && wordCount(chunk.slice(chunk.length - fresh).join(" ")) < minWords) {
        prev.text += "\n" + chunk.slice(chunk.length - fresh).join("\n"); // tiny tail: fold into the previous chunk
      } else {
        out.push({ heading: section.heading, text: last });
      }
    }
  }
  return out;
}

function splitLong(paragraph: string, maxWords: number): string[] {
  const parts: string[] = [];
  let cur: string[] = [];
  let n = 0;
  for (const s of sentences(paragraph)) {
    const w = wordCount(s);
    if (n + w > maxWords && cur.length) {
      parts.push(cur.join(" "));
      cur = [];
      n = 0;
    }
    cur.push(s);
    n += w;
  }
  if (cur.length) parts.push(cur.join(" "));
  return parts;
}
