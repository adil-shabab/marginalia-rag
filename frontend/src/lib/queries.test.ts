import { describe, expect, it } from "vitest";
import { pollUntilSummary } from "./queries";

const q = (data: object | undefined, dataUpdateCount = 1) => ({ state: { data, dataUpdateCount } });

describe("pollUntilSummary", () => {
  it("keeps checking while the file is being read", () => {
    expect(pollUntilSummary(q({ latest: { status: "processing" } }))).toBe(2000);
  });
  it("keeps checking after 'ready' until the summary lands", () => {
    expect(pollUntilSummary(q({ current: {}, summary: "", latest: { status: "ready" } }))).toBe(2000);
  });
  it("stops once the summary is there", () => {
    expect(pollUntilSummary(q({ current: {}, summary: "A lease.", latest: { status: "ready" } }))).toBe(false);
  });
  it("gives up after about a minute so a failed summary can't poll forever", () => {
    expect(pollUntilSummary(q({ current: {}, summary: "", latest: { status: "ready" } }, 30))).toBe(false);
  });
  it("does nothing for a file that couldn't be read", () => {
    expect(pollUntilSummary(q({ current: null, summary: "", latest: { status: "failed" } }))).toBe(false);
  });
});
