import { describe, expect, it } from "vitest";
import { dedupe, rankForQuestion } from "./passages";
import type { Citation } from "./types";

const c = (n: number, doc: string, snippet: string): Citation => ({
  n, chunk_id: n, document_id: doc, document_title: doc, version_no: 1, page_start: 1, page_end: 1, kind: "text", snippet, score: 1,
});

describe("dedupe", () => {
  it("merges near-identical passages from the same document only", () => {
    const a = c(1, "A", "Employees who resign must serve a notice period of 60 days. HR may buy it out.");
    const b = c(2, "A", "Employees who resign must serve a notice period of 60 days. HR may buy it out with approval.");
    const other = c(3, "B", "Employees who resign must serve a notice period of 60 days. HR may buy it out.");
    const different = c(4, "A", "Annual leave is 24 days per year with ten days carry forward.");
    expect(dedupe([a, b, other, different]).map((x) => x.n)).toEqual([1, 3, 4]);
  });
});

describe("rankForQuestion", () => {
  it("puts the passage that states the asked fact first", () => {
    const lockin = c(1, "L", "The lock-in period is six months; a tenant leaving early forfeits one month's rent.");
    const rent = c(2, "L", "Monthly rent is INR 32,000, payable by the 5th. A late fee applies after the 10th.");
    expect(rankForQuestion([lockin, rent], "How much is the monthly rent?")[0].n).toBe(2);
  });
  it("matches plural question words to singular table headers", () => {
    const title = c(1, "M", "AeroPure X3 Smart Air Purifier user manual, revision C.");
    const table = { ...c(2, "M", "| Specification | Value |\n|---|---|\n| Specification sheet | Coverage 45 m2 |"), kind: "table" as const };
    expect(rankForQuestion([title, table], "What are the specifications?")[0].n).toBe(2);
  });
});
