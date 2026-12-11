# DocChat – Build Plan (20 phases)

Chat with your own documents (RAG). Django + React, one command: `docker compose up --build`.
Each phase ends with tests passing and a git commit.

## Backend (B1–B10)

| # | Phase | Done when |
|---|-------|-----------|
| B1 | **Scaffold** – Django project, Postgres+pgvector, Redis, Docker Compose, env-based settings, `/api/health` | `docker compose up` serves health; pytest runs |
| B2 | **Auth** – email user model, signup / login / refresh (JWT), `/api/auth/me`, delete account | auth tests pass |
| B3 | **Documents & upload** – Document + DocumentVersion models, upload API, file type/size validation, private storage, owner-scoped querysets | user B can't see user A's docs (tested) |
| B4 | **Parsing & chunking** – PDF (text + tables → Markdown, per page), DOCX, TXT/MD; token-aware chunking that keeps page refs | parser tests on real PDF with tables |
| B5 | **Embeddings & ingestion** – pgvector Chunk model, local embeddings (fastembed, no data leaves server), Celery worker, status `queued → processing → ready / failed` | upload → ready with chunks (tested) |
| B6 | **Retrieval & grounded answers** – hybrid search (vector + full-text) filtered by owner & current version, relevance threshold, Claude answer with numbered citations, “not found” refusal, streaming (SSE) | answer cites sources; off-topic question refused |
| B7 | **Versioning & real deletion** – upload new version → atomic swap; delete removes file + chunks + all versions; chat citations of deleted docs redacted | v2 replaces v1, delete leaves nothing (tested) |
| B8 | **Untrusted-content safety & summaries** – prompt-injection defences (delimiters, instruction hierarchy, output check), per-document summary + suggested questions | injection doc can't change behaviour (tested) |
| B9 | **Rate limiting & idempotency** – Redis-backed throttles (login, signup, upload, ask), `Idempotency-Key` for upload/ask/new-version, upload content-hash dedupe | 429 + replayed idempotent responses (tested) |
| B10 | **Load balancing & hardening** – nginx gateway load-balancing 2 backend replicas, health checks, security headers, structured logs, `X-Served-By` | traffic hits both replicas; full suite green |

## Frontend (F1–F10)

| # | Phase | Done when |
|---|-------|-----------|
| F1 | **Scaffold & design system** – Vite + React + TypeScript + Tailwind, colour tokens, fonts, base UI components | builds in Docker |
| F2 | **API client & auth state** – typed fetch client, JWT refresh, idempotency keys, React Query, protected routes | login persists across reloads |
| F3 | **Landing + Sign up / Log in** – attractive split-screen auth, inline validation, friendly errors | can sign up & log in |
| F4 | **App shell** – sidebar (documents + chats), responsive/mobile drawer, toasts, dark mode | navigable shell |
| F5 | **Document library & upload** – drag-and-drop, multi-file, progress bars, live status, empty state | upload → ready shown live |
| F6 | **Document detail** – summary, suggested questions, version history, upload new version, delete with confirm | versions + delete work from UI |
| F7 | **Chat** – conversations, streaming answers, markdown, scope to all / selected docs | streamed answer visible |
| F8 | **Citations UX** – source chips → side panel with page + highlighted snippet, “not found” state, confidence hint | every answer is traceable |
| F9 | **Polish & a11y** – skeletons, keyboard shortcuts (⌘K new chat, / focus), onboarding tips, focus rings, reduced motion | smooth UX |
| F10 | **One-command run & E2E** – gateway serves built SPA, Playwright smoke test (signup → upload → ask → cite → delete), README, AI notes | `docker compose up --build` → full flow passes |

## UX round 2 (after a walkthrough as a new user)

| Phase | Goal | What changes |
|---|---|---|
| U1 | **Start faster** | Clean document names from file names, numbered duplicates, "Try asking" question cards on the home screen, drop files anywhere in the app |
| U2 | **Chat that helps you continue** | Attach files from the question box, copy answer, ask again, follow-up suggestions, jump to latest, better mobile question box |
| U3 | **Answers that are easy to scan** | Passages mode: best match first and the rest folded, duplicate passages merged; "not found" suggests what to try next |
| U4 | **Manage documents without opening them** | Row actions (ask, rename, delete), sort and status filters, "ready – ask now" notification when a document finishes reading |
| U5 | **Help, mobile, finish** | Keyboard shortcuts help (?), mobile pass, E2E updated, README updated |

## UX round 3 (second walkthrough: screens not touched in round 2) – done

| Phase | Goal | What changes |
|---|---|---|
| V1 | **Sign up without friction** | Button never mysteriously disabled; field errors on blur and on submit, focus moves to the first problem; live password checklist; Caps Lock warning; return to the page you were on after logging in |
| V2 | **Find your chats** | Chats grouped by date, search, rename and delete from the sidebar, long lists collapsed |
| V3 | **Try it in one click** | "Try with sample documents" for empty accounts, so a new user gets a real answer within seconds |
| V4 | **Document page that answers** | Ask right on the document page, past chats about the document, fewer suggestion chips, compact versions |
| V5 | **Errors you can recover from** | Friendly not-found pages with a way back, offline banner, "session ended – log in again" that returns you to the same page; E2E + docs |
