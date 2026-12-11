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
  it("prefers the passage containing the asked phrase word-for-word", () => {
    const lockin = c(1, "L", "If the tenant leaves during the lock-in period, the tenant forfeits one month's rent from the deposit.");
    const clause = c(2, "L", "It may be renewed by consent. 2. Rent and Deposit Monthly rent is INR 32,000. A refundable security deposit of INR 1,60,000 has been paid.");
    expect(rankForQuestion([lockin, clause], "What does the lease agreement say about rent and deposit?")[0].n).toBe(2);
  });
  it("ignores the document's own name when ranking its passages", () => {
    const cover = c(1, "Lease agreement", "Residential Lease Agreement made on 1 March 2026 between the landlord and tenant.");
    const clause = c(2, "Lease agreement", "Rent and Deposit Monthly rent is INR 32,000. A security deposit of INR 1,60,000 is refundable.");
    expect(rankForQuestion([cover, clause], "What does the lease agreement say about rent and deposit?")[0].n).toBe(2);
  });
  it("keeps search order when the difference is only label overlap", () => {
    const table = { ...c(1, "R", "| Region | Q3 FY2025 | Q3 FY2026 |\n|---|---|---|\n| North America | 41.7 | 51.3 |"), kind: "table" as const };
    const intro = c(2, "R", "Q3 FY2026 Financial Report. Highlights: Revenue grew 18% year on year.");
    expect(rankForQuestion([table, intro], "What was revenue in North America in Q3 FY2026?")[0].n).toBe(1);
  });
  it("matches plural question words to singular table headers", () => {
    const title = c(1, "M", "AeroPure X3 Smart Air Purifier user manual, revision C.");
    const table = { ...c(2, "M", "| Specification | Value |\n|---|---|\n| Specification sheet | Coverage 45 m2 |"), kind: "table" as const };
    expect(rankForQuestion([title, table], "What are the specifications?")[0].n).toBe(2);
  });
});
