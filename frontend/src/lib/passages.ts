import type { Citation } from "./types";
import { matchScore, phraseBonus, words } from "./highlight";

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

/** Passages mode has no writer to pick the right passage. Search order (meaning + keywords) is usually right,
 *  so only promote a passage that states what was asked clearly better than search's first pick. */
export function rankForQuestion(citations: Citation[], question: string): Citation[] {
  if (citations.length < 2) return citations;
  const score = (c: Citation) => {
    const q = focusQuestion(question, c.document_title);
    return matchScore(c.snippet, q, c.kind) + phraseBonus(c.snippet, q);
  };
  const scored = citations.map((c, i) => ({ c, i, s: score(c) }));
  const top = scored[0].s;
  const challenger = scored.slice(1).sort((a, b) => b.s - a.s || a.i - b.i)[0];
  const clearlyBetter = challenger.s >= top + 2 || (top === 0 && challenger.s > 0);
  if (!clearlyBetter) return citations;
  return [challenger.c, ...citations.filter((c) => c !== challenger.c)];
}

/** "What does the lease agreement say about rent?" – inside the lease agreement, only "rent" tells passages apart. */
export function focusQuestion(question: string, documentTitle: string): string {
  const title = new Set(documentTitle.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  const kept = question.split(/\s+/).filter((w) => !title.has(w.toLowerCase().replace(/[^a-z0-9]/g, "")));
  return kept.length ? kept.join(" ") : question;
}
