import { describe, expect, it } from "vitest";
import { claimFor, highlightProse, highlightRows, parseTable } from "./highlight";

describe("highlight", () => {
  it("finds the sentence carrying a marker", () => {
    expect(claimFor("Leave is 30 days [1]. Notice is 90 days [2].", 2)).toBe("Notice is 90 days [2].");
  });
  it("highlights the supporting sentence", () => {
    const segs = highlightProse(
      "Unused annual leave lapses on 31 March. Employees who resign must serve a notice period of 90 days. The notice period may be bought out.",
      "You must give 90 days of notice when you resign [1].",
    );
    expect(segs.filter((s) => s.hit).map((s) => s.text)).toContain("Employees who resign must serve a notice period of 90 days.");
    expect(segs[0].hit).toBe(false);
  });
  it("highlights matching table rows", () => {
    const t = parseTable("| Leave type | Days per year |\n|---|---|\n| Annual leave | 30 |\n| Sick leave | 12 |")!;
    expect(t.header).toEqual(["Leave type", "Days per year"]);
    expect([...highlightRows(t.rows, "Annual leave is 30 days per year [1].")]).toEqual([0]);
  });
});

import { pageLabel } from "@/components/EvidencePanel";
describe("pageLabel", () => {
  it("formats single and ranges", () => {
    expect(pageLabel({ page_start: 2, page_end: 3 })).toBe("Pages 2–3, ");
    expect(pageLabel({ page_start: 4, page_end: 4 })).toBe("Page 4, ");
    expect(pageLabel({ page_start: null, page_end: null })).toBe("");
  });
});
