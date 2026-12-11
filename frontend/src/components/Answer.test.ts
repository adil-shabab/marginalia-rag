import { describe, expect, it } from "vitest";
import { linkCitations } from "./Answer";

describe("linkCitations", () => {
  it("links only citations that exist", () => {
    expect(linkCitations("Leave is 24 days [1][3].", new Set([1]))).toBe("Leave is 24 days [1](#cite-1)[3].");
  });
  it("leaves markdown links alone", () => {
    expect(linkCitations("see [2](http://x)", new Set([2]))).toBe("see [2](http://x)");
  });
});
