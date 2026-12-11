import { describe, expect, it } from "vitest";
import { createSSEParser, toApiError, type AskEvent } from "./api";

describe("SSE parser", () => {
  it("handles events split across chunks", () => {
    const got: AskEvent[] = [];
    const feed = createSSEParser((e) => got.push(e));
    feed('event: meta\ndata: {"user_message_id":"1"}\n\nevent: del');
    feed('ta\ndata: {"text":"Hello "}\n\n');
    feed('event: delta\ndata: {"text":"world [1]"}\n\nevent: done\ndata: {"message":{"id":"m"}}\n\n');
    expect(got.map((e) => e.event)).toEqual(["meta", "delta", "delta", "done"]);
    expect(got.filter((e) => e.event === "delta").map((e: any) => e.data.text).join("")).toBe("Hello world [1]");
  });
});

describe("toApiError", () => {
  it("maps field errors", async () => {
    const res = new Response(JSON.stringify({ error: { code: "invalid", message: "x", fields: { email: ["Taken."] } } }), { status: 400 });
    const e = await toApiError(res);
    expect(e.field("email")).toBe("Taken.");
  });
  it("uses non_field_errors as the message", async () => {
    const res = new Response(JSON.stringify({ error: { code: "invalid", message: "x", fields: { non_field_errors: ["Email or password is incorrect."] } } }), { status: 400 });
    expect((await toApiError(res)).message).toBe("Email or password is incorrect.");
  });
  it("handles nginx 429 without JSON", async () => {
    const e = await toApiError(new Response("<html>", { status: 429, headers: { "Retry-After": "3" } }));
    expect(e.code).toBe("rate_limited");
    expect(e.retryAfter).toBe(3);
  });
  it("hides 5xx details", async () => {
    expect((await toApiError(new Response("boom", { status: 502 }))).message).toMatch(/server had a problem/);
  });
});
