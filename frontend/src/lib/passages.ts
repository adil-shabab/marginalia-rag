import type { Citation } from "./types";
import { matchScore, words } from "./highlight";

/** Overlapping chunks often repeat the same text. Keep one of each near-duplicate (same document, ≥80% word overlap). */
export function dedupe(citations: Citation[]): Citation[] {
  const kept: { c: Citation; w: Set<string> }[] = [];
  for (const c of citations) {
    const w = words(c.snippet);
    const dup = kept.some((k) => {
      if (k.c.document_id !== c.document_id) return false;
      let both = 0;
      w.forEach((x) => k.w.has(x) && both++);
      return both / Math.max(1, Math.min(w.size, k.w.size)) >= 0.8;
    });
    if (!dup) kept.push({ c, w });
  }
  return kept.map((k) => k.c);
}

/** Passages mode has no writer to pick the right passage, so put the one whose words best match the question first.
 *  Ties keep the search order (which already blends meaning and keywords). */
export function rankForQuestion(citations: Citation[], question: string): Citation[] {
  return citations
    .map((c, i) => ({ c, i, s: matchScore(c.snippet, question, c.kind) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.c);
}
