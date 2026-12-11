import { describe, expect, it } from "vitest";
import { dateGroup } from "./format";

describe("dateGroup", () => {
  const now = new Date(2026, 11, 11, 9, 0); // 11 Dec, 09:00 local
  it("uses calendar days", () => {
    expect(dateGroup(new Date(2026, 11, 11, 0, 5).toISOString(), now)).toBe("Today");
    expect(dateGroup(new Date(2026, 11, 10, 23, 55).toISOString(), now)).toBe("Yesterday");
    expect(dateGroup(new Date(2026, 11, 6).toISOString(), now)).toBe("Previous 7 days");
    expect(dateGroup(new Date(2026, 10, 1).toISOString(), now)).toBe("Earlier");
  });
});
