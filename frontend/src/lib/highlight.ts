/** Find which parts of a source passage support a given answer sentence, by word overlap. */
const STOP = new Set(
  "the a an and or of to in on for is are was were be been with by at as it its this that these those from which who what when where how do does did can could should would may might must will shall not no yes than then there their they them you your our we he she his her has have had per each any all into over under about also more most less such only very".split(" "),
);

export function words(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/\[\d+\]/g, " ")
      .match(/[a-z0-9][a-z0-9,.'-]*[a-z0-9]|[a-z0-9]/g)
      ?.map((w) => w.replace(/,/g, ""))
      .filter((w) => !STOP.has(w) && (w.length > 2 || /\d/.test(w)))
      // Light stemming so "specifications" finds "Specification" and "rents" finds "rent".
      .map((w) => (w.length > 4 && /[^s]s$/.test(w) && !/\d/.test(w) ? w.slice(0, -1) : w)) ?? [],
  );
}

/** The sentence of the answer that carries marker [n]. */
export function claimFor(answer: string, n: number): string {
  const sentences = answer.split(/(?<=[.!?])\s+|\n+/);
  return sentences.find((s) => s.includes(`[${n}]`)) || answer;
}

export type Segment = { text: string; hit: boolean };

/** Split prose into sentences and mark the best-supporting ones (max 2). */
export function highlightProse(passage: string, claim: string): Segment[] {
  const target = words(claim);
  const parts = passage.split(/(?<=[.!?])\s+/);
  const scored = parts.map((p, i) => {
    const w = words(p);
    let overlap = 0;
    w.forEach((x) => target.has(x) && (overlap += /\d/.test(x) ? 3 : 1)); // numbers matter most
    return { i, score: overlap / Math.sqrt(w.size + 1) };
  });
  const best = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, 2);
  const top = best[0]?.score ?? 0;
  const hits = new Set(best.filter((b) => b.score >= top * 0.6).map((b) => b.i));
  return parts.map((text, i) => ({ text, hit: hits.has(i) }));
}

/** For Markdown tables: which body rows (0-based) support the claim. */
export function highlightRows(rows: string[][], claim: string): Set<number> {
  const target = words(claim);
  const scores = rows.map((r) => {
    let s = 0;
    words(r.join(" ")).forEach((x) => target.has(x) && (s += /\d/.test(x) ? 3 : 1));
    return s;
  });
  const top = Math.max(0, ...scores);
  return new Set(top > 0 ? scores.flatMap((s, i) => (s >= top * 0.6 ? [i] : [])) : []);
}

export function parseTable(md: string): { header: string[]; rows: string[][] } | null {
  const lines = md.trim().split("\n").filter((l) => l.trim().startsWith("|"));
  if (lines.length < 2) return null;
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split(" | ").map((c) => c.trim().replace(/\\\|/g, "|"));
  return { header: cells(lines[0]), rows: lines.slice(2).map(cells) };
}

/** How well a passage answers a question: best sentence (or table row, with its column headers) word overlap.
 *  Real numbers (32,000, 24) count triple; labels that merely contain digits (Q3, FY2026) count once. */
export function matchScore(passage: string, question: string, kind: "text" | "table"): number {
  const target = words(question);
  const t = kind === "table" ? parseTable(passage) : null;
  const units = t ? t.rows.map((r) => [...t.header, ...r].join(" ")) : passage.split(/(?<=[.!?])\s+/);
  let best = 0;
  for (const u of units) {
    let s = 0;
    words(u).forEach((x) => target.has(x) && (s += /^\d[\d.,%]*$/.test(x) ? 3 : 1));
    best = Math.max(best, s);
  }
  return best;
}

/** Longest run of question words (two or more, at least one meaningful) that appears word-for-word in the passage.
 *  "rent and deposit" in the question and in a heading is a much stronger signal than the two words apart. */
export function phraseBonus(passage: string, question: string): number {
  const toks = (t: string) => t.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const q = toks(question);
  const p = " " + toks(passage).join(" ") + " ";
  let best = 0;
  for (let i = 0; i < q.length; i++) {
    for (let j = i + 2; j <= q.length; j++) {
      const span = q.slice(i, j);
      if (!span.some((w) => !STOP.has(w) && w.length > 2)) continue;
      if (p.includes(" " + span.join(" ") + " ")) best = Math.max(best, span.filter((w) => !STOP.has(w)).length);
      else break;
    }
  }
  return best >= 2 ? best : 0;
}
