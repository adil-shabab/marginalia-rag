<div align="center">

# Marginalia

**Chat with your documents, and see the page every answer came from.**

Upload contracts, policies, manuals and reports, then ask questions in plain language.
Every answer links to the exact passage and page it came from.
If the answer isn't in your documents, Marginalia says so instead of guessing.

![Django](https://img.shields.io/badge/Django-5.1-0C4B33?logo=django&logoColor=white)
![React](https://img.shields.io/badge/React-18-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/Postgres-16%20%2B%20pgvector-4169E1?logo=postgresql&logoColor=white)
![Celery](https://img.shields.io/badge/Celery-Redis-37814A?logo=celery&logoColor=white)
![Docker](https://img.shields.io/badge/run-docker%20compose%20up-2496ED?logo=docker&logoColor=white)
![Tests](https://img.shields.io/badge/tests-77%20backend%20%C2%B7%2026%20unit%20%C2%B7%205%20e2e-14866d)

<img src="docs/screenshots/answer.png" alt="An answer in Marginalia, with the supporting sentences highlighted and a link to the source page" width="860">

</div>

---

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [Screenshots](#screenshots)
- [How it works](#how-it-works)
- [What users asked for and what the product does](#what-users-asked-for-and-what-the-product-does)
- [Production concerns](#production-concerns)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [API](#api)
- [Configuration](#configuration)
- [Testing](#testing)
- [Decisions and trade-offs](#decisions-and-trade-offs)
- [What I chose not to build](#what-i-chose-not-to-build)
- [Biggest risks](#biggest-risks)
- [How AI was used to build this](#how-ai-was-used-to-build-this)

> **Background.** This project was built as a take-home assignment ("Chat With Your Documents")
> for ViralLens. The brief suggested TypeScript / Next.js / Express; the hiring team agreed by email
> that I could use my main stack, **Python / Django + React (TypeScript)**.

---

## Features

**Answers you can trust**
- Answers come **only from your documents**: no outside knowledge, no guessing.
- Every claim carries a citation `[1]`. Click it to see the exact passage, document, version and page, with the supporting sentence or table row highlighted.
- If nothing relevant is found, you get **"Not in your documents"** plus next steps, never a made-up answer.
- Answers stream in word by word.

**Built for real documents**
- PDF, Word, TXT and Markdown, up to 25 MB each. Long PDFs and tables are handled properly.
- **Versions:** upload an updated file and answers switch to it as soon as it has been read. The old version is never used again.
- **Untrusted documents:** text that tries to instruct the AI ("ignore all previous instructions…") is treated as data, and you see a warning with the page it's on.
- A summary and suggested questions for every document. Each suggestion is checked to be answerable before it is shown.

**Private by design**
- Every query, including the vector search itself, is limited to your own account. Other users' links return 404.
- Embeddings are created **locally**; document text never leaves the server for indexing.
- **Delete means gone:** the file, every version, all extracted text and embeddings, *and* any answers that quoted it.

**Easy to use**
- **Try it in one click:** a new account can load four sample documents and get a sourced answer within seconds.
- Drop files anywhere, ask from any document's page, and find past chats by date or search.
- Clear errors with a way out: offline banner, "Your session ended", a rate-limit countdown, friendly dead-link pages.
- Keyboard shortcuts (`?`, `⌘K`) and mobile layouts.

---

## Quick start

**Requirements:** Docker Desktop (or Docker Engine with Compose v2.24 or later). Nothing else.

```bash
git clone https://github.com/adil-shabab/marginalia-rag.git
cd marginalia-rag
docker compose up --build
```

Open **http://localhost:8080**, create an account, and click **Add samples**, or upload your own files.

One command starts everything: Postgres + pgvector, Redis, migrations, two API servers behind an
nginx load balancer, the background worker, and the web app. The first build takes a few minutes
(it downloads the embedding model into the image).

**AI-written answers (optional).** Without an API key the app works fully in *passages mode*: it shows
the best-matching passages, with sources and highlights, instead of a written answer. To turn on
answers written by Claude:

```bash
cp .env.example .env      # then set ANTHROPIC_API_KEY=...
docker compose up --build
```

**Test documents.** [`samples/test-pack/`](samples/test-pack/) has five realistic PDFs (a lease, a
table-heavy financial report, a security policy in two versions, an 8-page product manual, and a
vendor proposal with a hidden prompt injection), plus a guide of questions to try
([`00-TEST-GUIDE.pdf`](samples/test-pack/00-TEST-GUIDE.pdf)).

---

## Screenshots

| Home: suggested questions from your own documents | Untrusted document warning |
|---|---|
| <img src="docs/screenshots/home.png" alt="Home screen with Try asking cards" width="420"> | <img src="docs/screenshots/document-warning.png" alt="Document page warning about instructions aimed at AI" width="420"> |
| **Answer with evidence (passages mode)** | **Sign up** |
| <img src="docs/screenshots/answer.png" alt="Answer with highlighted passage" width="420"> | <img src="docs/screenshots/login.png" alt="Sign-up page" width="420"> |

---

## How it works

```
browser ──► nginx gateway ──► Django API ×2 (load-balanced) ──► Postgres + pgvector
             SPA + /api        auth, documents, chat (SSE)     ▲
                                     │ enqueue                  │ chunks + vectors
                                     ▼                          │
                                   Redis ◄──── Celery worker ───┘
                       (queue, rate limits,    parse → chunk → embed (local) → index
                        idempotency keys)      → promote version → summary
```

### Ingestion (background worker)

1. **Parse.** `pdfplumber` walks each page top to bottom and finds the tables. Text and tables are
   kept in reading order, and each one keeps its page number. DOCX (paragraphs and tables in body
   order), TXT and MD are supported too.
2. **Chunk.** Prose is cut into chunks of about 180 words with a 30-word overlap. Tables are chunked
   by rows, and **the header row is repeated in every chunk**, so "30" always stays next to
   "Annual leave / Days per year".
3. **Embed.** `bge-small-en-v1.5` runs **locally** (fastembed / ONNX, baked into the image). Each
   chunk is embedded with its document title for context.
4. **Index.** Chunks are stored in Postgres with a pgvector **HNSW** index and a generated
   `tsvector` column (GIN index) for full-text search. `owner_id` and `version_id` are stored on
   every chunk.
5. **Promote.** A version becomes *current* only once it is fully indexed. This happens in one
   transaction with the document row locked, and the old version's chunks are deleted. A partial
   unique constraint guarantees one current version per document.
6. **Summarise.** A short summary and suggested questions are generated. Text that looks like
   prompt injection is flagged and shown to the user as a warning.

The ingest task is **idempotent** (Celery `acks_late`): if a worker dies mid-job, the re-delivered
task cleans up and redoes the work instead of duplicating it.

### Answering a question

1. **Hybrid retrieval.** Vector similarity (top 24) and Postgres full-text search (top 24) are
   fused with Reciprocal Rank Fusion → top 8. **One SQL query** filters by
   `owner = me AND version is current`.
2. **Relevance gate.** If the best match scores below a calibrated threshold (0.58), the app
   refuses without calling the LLM. A passage containing every key word of the question gets a
   small bonus, so short questions like "Are pets allowed?" aren't refused
   ([calibration notes](docs/calibration.md)).
3. **Generate.** Claude receives the passages as numbered `<source>` blocks marked as untrusted
   data. It must cite `[n]` for every claim or reply `NOT_FOUND`. The answer is streamed to the
   browser over Server-Sent Events.
4. **Verify.** An answer with no valid citations is turned into a refusal.
5. **Show the evidence.** Clicking `[n]` opens the passage. The supporting sentence or table row is
   highlighted, and there is a link that opens the PDF at that page.

---

## What users asked for and what the product does

| What users said | What Marginalia does |
|---|---|
| "A wrong answer is worse than no answer… show me where it came from" | Relevance gate, cite-or-refuse prompt, uncited answers are refused, page-level evidence panel with highlighting |
| "My documents are private" | Owner filter inside every query (including vector search), 404 (not 403) for other users' objects, files outside the web root and served only after an auth check, idempotency keys scoped per user, local embeddings |
| "I upload newer versions; don't answer from the old one" | Atomic version swap; old chunks are purged; a failed v2 keeps v1 live; an older version that finishes late is never promoted; old answers are flagged "from an older version" |
| "Long PDFs full of tables" | Table-aware parsing, header-repeating table chunks, page numbers on every chunk, background ingestion with live status, clear errors for scanned or corrupt files |
| "Half my documents were written by other people" | Summary and suggested questions per document; prompt-injection detection with a visible warning; sources treated as untrusted data in the prompt; no breaking out of `</source>` |
| "When I delete something, it should be gone" | Deletes the file, every version, the chunks and embeddings, **and redacts chat answers that quoted it**; account deletion wipes everything |

---

## Production concerns

| Concern | How it's handled |
|---|---|
| **Load balancing** | nginx in front of **2 stateless API replicas** (JWT auth, shared file volume). `proxy_next_upstream` retries a failed request on the other replica; tested by killing a replica under traffic. |
| **Rate limiting** | Two layers. Per IP at the edge (nginx, 20 req/s, burst 60) and for log-in/sign-up (10/min); per user for upload (30/hour) and ask (30/min). Counters live in Redis, so limits hold across replicas. The UI shows a live countdown on 429. |
| **Idempotency** | `Idempotency-Key` on upload, new version and ask, **including streamed answers**. Stored in Redis for 24 h: a retry replays the original response; a concurrent duplicate gets 409; a reused key with a different body gets 422. No duplicate documents, no paying twice for the same question. |
| **Background jobs** | Celery with `acks_late` and prefetch 1; idempotent tasks; retries with a clear failure message for the user. |
| **Observability** | A request ID on every request and log line (JSON logs), and `/api/health` reports DB, Redis and which replica answered. |
| **Security** | Upload validation by magic bytes, files outside the web root with random names, strict CSP and security headers, no secrets in git. |

---

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Python 3.12, Django 5.1, Django REST Framework, SimpleJWT, gunicorn |
| Background work | Celery + Redis |
| Database and search | PostgreSQL 16 + **pgvector** (HNSW), Postgres full-text search |
| Embeddings | fastembed, `BAAI/bge-small-en-v1.5` (384 dimensions, runs locally) |
| LLM | Anthropic Claude via the official `anthropic` SDK (default `claude-opus-5-5`), streaming |
| Parsing | pdfplumber, python-docx |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, react-router |
| Gateway | nginx (load balancer, SPA hosting, security headers) |
| Testing | pytest (real Postgres + Redis), Vitest, Playwright |
| Run | Docker Compose: one command |

---

## Project structure

```
backend/
  config/          settings (all from env vars), urls, celery
  apps/accounts/   custom user (email login), sign-up, log-in, me
  apps/documents/  upload validation, storage, parsing, chunking, local embeddings,
                   ingest + summary tasks, versions, deletion, injection detection
  apps/chat/       conversations, hybrid retrieval, relevance gate, Claude client, SSE answers
  apps/core/       health, error format, request IDs + logging, throttles, idempotency
frontend/
  src/pages/       AuthPage, NewChat (home), ChatPage, Library, DocumentPage, Account
  src/components/  Composer, Answer, EvidencePanel, PassagesAnswer, ChatList, Dropzone, …
  src/lib/         typed API client (silent token refresh, SSE, upload progress), auth, queries
  e2e/             Playwright journeys against the running stack
gateway/           nginx config + Dockerfile that builds and serves the frontend
samples/           test documents (tables, versions, prompt injection)
docs/              calibration notes, AI notes, screenshots
bin/test           runs the backend test suite in Docker
```

---

## API

All endpoints are under `/api/`. All need a JWT (`Authorization: Bearer …`) except sign-up, log-in, refresh and health.
Errors always use the shape `{"error": {"code", "message", "fields"}}`.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/auth/signup` · `/auth/login` | Create an account / log in → user + tokens |
| `POST` | `/auth/refresh` | New access token |
| `GET` | `/auth/me` | Current user |
| `GET` | `/health` | DB + Redis status, replica ID |
| `GET` `POST` | `/documents` | List / upload (returns 201 at once; reading happens in the background) |
| `GET` `PATCH` `DELETE` | `/documents/{id}` | Detail (versions, summary, warnings) / rename / delete everywhere |
| `POST` | `/documents/{id}/versions` | Upload a new version |
| `DELETE` | `/documents/{id}/versions/{vid}` | Delete an old version |
| `POST` | `/documents/{id}/reprocess` | Retry reading a failed or stuck version |
| `GET` | `/documents/{id}/file` | The original file (owner only) |
| `GET` `POST` | `/chat/conversations` | List / start a chat (optionally scoped to `document_ids`) |
| `GET` `PATCH` `DELETE` | `/chat/conversations/{id}` | Open / rename / delete a chat |
| `POST` | `/chat/conversations/{id}/ask` | Ask; streams SSE events `meta → sources → delta… → done` |

---

## Configuration

All settings are environment variables, documented in [`.env.example`](.env.example). All are optional for a local run.

| Variable | Default | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | *(empty)* | Turns on AI-written answers. Empty means passages mode. |
| `LLM_MODEL` | `claude-opus-5-5` | Claude model used for answers and summaries |
| `RETRIEVAL_MIN_SCORE` | `0.58` | Relevance gate: below this, the app refuses |
| `MAX_UPLOAD_MB` | `25` | Maximum file size |
| `PORT` | `8080` | Port the app is served on |
| `THROTTLE_AUTH` · `THROTTLE_UPLOAD` · `THROTTLE_ASK` | `10/min` · `30/hour` · `30/min` | Rate limits (also `THROTTLE_ANON`, `THROTTLE_USER`) |
| `DJANGO_SECRET_KEY` | dev value | **Set a long random value in production** |

---

## Testing

```bash
bin/test                    # 77 backend tests (pytest, real Postgres + Redis in Docker)
cd frontend && npm test     # 26 unit tests (Vitest)
cd frontend && npm run e2e  # 5 Playwright end-to-end journeys against the running stack (uses local Chrome)
```

The tests focus on behaviour users care about, not just happy paths. They cover:
- **isolation:** a second user can't read, search or cite your documents;
- **versioning:** no old-version answers, and races between versions;
- **deletion and redaction;**
- **refusals and the relevance gate;**
- **prompt injection;**
- **idempotency:** replay, 409, 422;
- **rate limits.**

The backend tests run against real Postgres and Redis, not SQLite, because pgvector and full-text search must be real.

> The E2E journeys sign up fresh accounts, and log-in/sign-up is limited to 10 a minute per IP. If you
> run them back to back, wait a minute between runs or set `THROTTLE_AUTH=100/min` in `.env` locally.

---

## Decisions and trade-offs

- **Refuse rather than guess** (the decision I'd defend hardest). There are three independent gates:
  the retrieval threshold, the model's `NOT_FOUND`, and server-side citation checking. The cost is
  that some answerable but oddly phrased questions get refused. For people making real decisions,
  that's the right failure mode.
- **Postgres + pgvector instead of a separate vector database.** The owner filter sits in the same
  SQL as the similarity search, so isolation is easy to reason about and to test, and it's one less
  system to run. The trade-off is less raw vector-search scale than a dedicated store, which is fine
  well into millions of chunks.
- **Local embeddings.** Privacy (only the passages needed for an answer are ever sent out) and zero
  cost per upload. The trade-off is a slightly weaker model than the best hosted embedders and a
  larger Docker image (~1 GB).
- **Hybrid retrieval.** Pure vector search misses exact terms like clause numbers, product codes and
  names; pure keyword search misses paraphrases. RRF combines them with no tuning.
- **Delete old-version chunks on promotion; keep the old files.** Answers can *never* come from an
  old version, but users can still view the version history.
- **Redact answers that quoted a deleted document.** "Gone" should include things derived from it.
- **JWT in localStorage.** Simple, and works with SSE-over-fetch streaming. The trade-off is XSS
  exposure, reduced by a strict CSP and no third-party scripts. In production I'd move to httpOnly
  refresh cookies.
- **Celery + Redis instead of in-request processing.** Long PDFs never time out an upload, and tasks
  can be retried safely.
- **Passages mode with no API key.** Reviewers can run it without secrets, and it degrades gracefully
  if the LLM is down.

## What I chose not to build

- **OCR for scanned PDFs.** It's heavy and the quality varies. Scanned files are *detected* and
  explained clearly instead of indexing empty text.
- **Sharing and teams.** This is single-user privacy first. Sharing needs a proper permission model.
- **Email verification and password reset.** They need an email provider and aren't core to the
  question-answering experience.
- **Re-ranking models and an evaluation dashboard.** A cross-encoder re-ranker would be the next step.
- **Per-user quotas and billing.** Rate limits cover abuse for now.

## Biggest risks

1. **Plausible but wrong answers** built from correct passages combined wrongly (for example, mixing
   up two table rows). The evidence panel exists so users can check; an eval set of real
   question/answer pairs is the next thing I'd add.
2. **Data leaving the server.** Answering sends the relevant passages to the LLM provider. Some
   customers will need a self-hosted model, zero data retention or a region guarantee.
3. **Prompt injection** through uploaded documents. This is reduced (untrusted-data framing,
   detection, citation checks), not solved.
4. **Parsing quality.** Complex multi-page tables, multi-column layouts and scanned pages can still
   produce bad chunks.
5. **Passages mode picks by search order.** Without an API key, paraphrased questions ("notice to
   *end* the lease" when the clause says *terminate*) can show the right passage second. With an API
   key the model reads all the top passages.
6. **Threshold drift.** The relevance gate is calibrated for one embedding model and English text.
7. **Cost and latency** for very large uploads (embedding time) and long chats (LLM tokens).

---

## How AI was used to build this

I used Claude Code throughout, as a fast pair programmer, not as an authority:
- the rules it followed are in [`CLAUDE.md`](CLAUDE.md);
- the plan is in [`PLAN.md`](PLAN.md): 20 build phases plus two UX rounds, each with tests and a commit;
- **[`docs/AI_NOTES.md`](docs/AI_NOTES.md)** records where the AI was wrong and how I caught it.

Examples from those notes:
- a "smarter" ranking that made results worse;
- suggested questions the app itself refused;
- a fix that would have broken refusals.
