const STOP = new Set(
  ("a an and are as at be but by can do does for from had has have how i if in into is it its me my of on or our so than that the their them then there these they this to " +
    "was we were what when where which who why will with you your about tell please give show").split(" "),
);

/** Light stemmer: enough to match "societies" with "society" and "workshops" with "workshop". */
export function stem(word: string): string {
  let w = word;
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 5 && /(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return w;
}

/**
 * A few campus-domain synonym groups. The local embedder only sees shared words, so without this
 * "borrow textbooks" would miss "lends textbooks". (Gemini embeddings understand meaning on their own.)
 */
const SYNONYMS: Record<string, string> = {
  borrow: "lend", loan: "lend", rent: "lend", lending: "lend",
  inexpensive: "cheap", affordable: "cheap", budget: "cheap",
  eat: "food", meal: "food", dine: "food", dining: "food", restaurant: "food",
  hostel: "hostel", dorm: "hostel", dormitory: "hostel",
  prof: "professor", teacher: "professor", faculty: "professor",
  contest: "competition", tournament: "competition",
  workshop: "workshop", training: "workshop",
};

/** Lower-cased, stop-word-free, stemmed tokens. */
export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? [])
    .map((t) => t.replace(/'s$/, ""))
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem)
    .map((t) => SYNONYMS[t] ?? t);
}

export const wordCount = (text: string) => (text.match(/\S+/g) ?? []).length;

export function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map((s) => s.trim())
    .filter(Boolean);
}
