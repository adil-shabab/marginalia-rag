import type { Conversation, ConversationDetail, Doc, DocDetail, Message, User, Version } from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string[]>,
    public retryAfter?: number,
  ) {
    super(message);
  }
  field(name: string) {
    return this.fields?.[name]?.[0];
  }
}

const TOKENS = "marginalia.tokens";
type Tokens = { access: string; refresh: string };

export const tokens = {
  get(): Tokens | null {
    try {
      return JSON.parse(localStorage.getItem(TOKENS) || "null");
    } catch {
      return null;
    }
  },
  set(t: Tokens | null) {
    if (t) localStorage.setItem(TOKENS, JSON.stringify(t));
    else localStorage.removeItem(TOKENS);
    window.dispatchEvent(new Event("marginalia:auth"));
  },
};

export function newIdempotencyKey() {
  return crypto.randomUUID();
}

export async function toApiError(res: Response): Promise<ApiError> {
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON (e.g. nginx 429/502) */
  }
  const e = body?.error;
  const retry = Number(res.headers.get("Retry-After")) || e?.retry_after;
  if (res.status === 429) return new ApiError(429, "rate_limited", e?.message || "Too many requests. Wait a moment and try again.", undefined, retry);
  if (res.status >= 500 || !e) return new ApiError(res.status, "server", "The server had a problem. Try again in a moment.");
  const fields = e.fields && typeof e.fields === "object" ? e.fields : undefined;
  const first = fields?.non_field_errors?.[0];
  return new ApiError(res.status, e.code, first || e.message, fields, retry);
}

let refreshing: Promise<boolean> | null = null;

async function refresh(): Promise<boolean> {
  const t = tokens.get();
  if (!t) return false;
  refreshing ??= fetch("/api/auth/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: t.refresh }),
  })
    .then(async (r) => {
      if (!r.ok) {
        // Tell the login page why the user is there, so it can say so.
        sessionStorage.setItem("marginalia.sessionEnded", "1");
        tokens.set(null);
        return false;
      }
      const { access } = await r.json();
      tokens.set({ ...t, access });
      return true;
    })
    .catch(() => false)
    .finally(() => (refreshing = null));
  return refreshing;
}

function authHeaders(extra?: HeadersInit): Headers {
  const h = new Headers(extra);
  const t = tokens.get();
  if (t) h.set("Authorization", `Bearer ${t.access}`);
  return h;
}

/** fetch with auth, one silent token refresh on 401, and retries for network errors / 502-503. */
export async function raw(path: string, init: RequestInit = {}, retries = 2): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(path, { ...init, headers: authHeaders(init.headers) });
    } catch (err) {
      // Only retry when the request is safe to repeat (GET or has an Idempotency-Key).
      const safe = !init.method || init.method === "GET" || new Headers(init.headers).has("Idempotency-Key");
      if (safe && attempt < retries) {
        await sleep(400 * 2 ** attempt);
        continue;
      }
      throw new ApiError(0, "offline", "Can't reach the server. Check your connection and try again.");
    }
    if (res.status === 401 && tokens.get() && (await refresh())) {
      return fetch(path, { ...init, headers: authHeaders(init.headers) });
    }
    const safe = !init.method || init.method === "GET" || new Headers(init.headers).has("Idempotency-Key");
    if ((res.status === 502 || res.status === 503) && safe && attempt < retries) {
      await sleep(400 * 2 ** attempt);
      continue;
    }
    return res;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function json<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const res = await raw(path, { ...init, headers });
  if (!res.ok) throw await toApiError(res);
  return res.status === 204 ? (undefined as T) : res.json();
}

/** Upload with progress (XHR). Same Idempotency-Key on retry → never a duplicate document. */
export function uploadWithProgress<T>(path: string, form: FormData, onProgress: (pct: number) => void, key = newIdempotencyKey()): Promise<T> {
  const send = (): Promise<T> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", path);
      const t = tokens.get();
      if (t) xhr.setRequestHeader("Authorization", `Bearer ${t.access}`);
      xhr.setRequestHeader("Idempotency-Key", key);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
      xhr.onerror = () => reject(new ApiError(0, "offline", "Upload interrupted. Check your connection and try again."));
      xhr.onload = async () => {
        const res = new Response(xhr.responseText || null, {
          status: xhr.status,
          headers: { "Content-Type": "application/json", "Retry-After": xhr.getResponseHeader("Retry-After") || "" },
        });
        if (xhr.status >= 200 && xhr.status < 300) resolve(JSON.parse(xhr.responseText));
        else if (xhr.status === 401 && (await refresh())) send().then(resolve, reject);
        else reject(await toApiError(res));
      };
      xhr.send(form);
    });
  return send();
}

export type AskEvent =
  | { event: "meta"; data: { user_message_id: string } }
  | { event: "sources"; data: { sources: Message["citations"] } }
  | { event: "delta"; data: { text: string } }
  | { event: "done"; data: { message: Message } };

/** Parse a text/event-stream body incrementally. Exported for tests. */
export function createSSEParser(onEvent: (e: AskEvent) => void) {
  let buf = "";
  return (chunk: string) => {
    buf += chunk;
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      let event = "message";
      const data: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event: ")) event = line.slice(7).trim();
        else if (line.startsWith("data: ")) data.push(line.slice(6));
      }
      if (data.length) onEvent({ event, data: JSON.parse(data.join("\n")) } as AskEvent);
    }
  };
}

export async function ask(conversationId: string, question: string, onEvent: (e: AskEvent) => void, signal?: AbortSignal) {
  const res = await raw(`/api/chat/conversations/${conversationId}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": newIdempotencyKey() },
    body: JSON.stringify({ question }),
    signal,
  });
  if (!res.ok) throw await toApiError(res);
  // A replayed idempotent request returns the final message as JSON instead of a stream.
  if (!res.headers.get("Content-Type")?.includes("text/event-stream")) {
    onEvent({ event: "done", data: { message: await res.json() } });
    return;
  }
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  const feed = createSSEParser(onEvent);
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    feed(value);
  }
}

export const api = {
  signup: (body: { email: string; password: string; name?: string }) =>
    json<{ user: User; tokens: Tokens }>("/api/auth/signup", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    json<{ user: User; tokens: Tokens }>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
  me: () => json<User>("/api/auth/me"),
  updateMe: (body: Partial<User>) => json<User>("/api/auth/me", { method: "PATCH", body: JSON.stringify(body) }),
  deleteAccount: () => json<void>("/api/auth/me", { method: "DELETE" }),

  documents: () => json<Doc[]>("/api/documents"),
  document: (id: string) => json<DocDetail>(`/api/documents/${id}`),
  renameDocument: (id: string, title: string) => json<Doc>(`/api/documents/${id}`, { method: "PATCH", body: JSON.stringify({ title }) }),
  deleteDocument: (id: string) => json<void>(`/api/documents/${id}`, { method: "DELETE" }),
  deleteVersion: (id: string, vid: string) => json<void>(`/api/documents/${id}/versions/${vid}`, { method: "DELETE" }),
  reprocess: (id: string) => json<Version>(`/api/documents/${id}/reprocess`, { method: "POST" }),
  upload: (file: File, onProgress: (p: number) => void) => {
    const f = new FormData();
    f.append("file", file);
    return uploadWithProgress<DocDetail & { duplicate_of: { id: string; title: string } | null }>("/api/documents", f, onProgress);
  },
  uploadVersion: (id: string, file: File, onProgress: (p: number) => void) => {
    const f = new FormData();
    f.append("file", file);
    return uploadWithProgress<Version>(`/api/documents/${id}/versions`, f, onProgress);
  },
  fileUrl: async (id: string, versionId?: string) => {
    const res = await raw(`/api/documents/${id}/file${versionId ? `?version=${versionId}` : ""}`);
    if (!res.ok) throw await toApiError(res);
    return URL.createObjectURL(await res.blob());
  },

  conversations: () => json<Conversation[]>("/api/chat/conversations"),
  conversation: (id: string) => json<ConversationDetail>(`/api/chat/conversations/${id}`),
  createConversation: (document_ids: string[] = []) =>
    json<Conversation>("/api/chat/conversations", { method: "POST", body: JSON.stringify({ document_ids }) }),
  updateConversation: (id: string, body: Partial<Pick<Conversation, "title" | "document_ids">>) =>
    json<Conversation>(`/api/chat/conversations/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteConversation: (id: string) => json<void>(`/api/chat/conversations/${id}`, { method: "DELETE" }),
};
