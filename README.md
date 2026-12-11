# Marginalia: chat with your documents

Upload contracts, policies, manuals and reports, then ask questions in plain language.
Every answer links to **the exact passage and page it came from**. If the answer isn't in your
documents, Marginalia says so instead of guessing.

> **Stack note:** the brief lists TypeScript / Next.js / Express. The recruiter (Annu Singh) agreed
> by email on 10 Dec that I could use my main stack, **Python / Django + React (TypeScript)**.

---

## 1. How to run it

**Requirements:** Docker Desktop (or Docker Engine with Compose v2.24 or later).

```bash
git clone <this repo> && cd docchat
docker compose up --build          # one command: db, redis, 2× API, worker, gateway, web
```

Open **http://localhost:8080**, sign up and upload a file. Sample files are in [`samples/`](samples/):
a handbook with tables (v1 and v2) and a document with a prompt injection.

**AI answers (optional).** Without a key the app runs fully, but in *passages mode*: it shows the
best-matching passages with sources instead of a written answer. To turn on written answers:

```bash
cp .env.example .env        # then set ANTHROPIC_API_KEY=...
docker compose up --build
```

**Tests**

```bash
bin/test                    # 77 backend tests (pytest, real Postgres + Redis in Docker)
cd frontend && npm test     # 26 unit tests (vitest)
cd frontend && npm run e2e  # 5 Playwright end-to-end journeys against the running stack (uses local Chrome)
```

The E2E journeys sign up fresh accounts, and login/sign-up is limited to 10 a minute per IP. If you run
them back to back, wait a minute between runs or set `THROTTLE_AUTH=100/min` in `.env` locally.

Other settings (all optional) are documented in `.env.example` and `backend/config/settings.py`:
`PORT`, `LLM_MODEL` (default `claude-opus-5-5`), `RETRIEVAL_MIN_SCORE`, `MAX_UPLOAD_MB` and the throttle rates.

---

## 2. How it works

```
browser ──► nginx gateway ──► Django API ×2 (load-balanced) ──► Postgres + pgvector
             SPA + /api        auth, documents, chat (SSE)     ▲
                                     │ enqueue                  │ chunks + vectors
                                     ▼                          │
                                   Redis ◄──── Celery worker ───┘
                       (queue, rate limits,    parse → chunk → embed (local) → index
                        idempotency keys)      → promote version → summary
```

**Ingestion (background worker)**
1. **Parse.** `pdfplumber` walks each page top to bottom and finds the tables. Text and tables are
   kept in reading order, and each one keeps its page number. DOCX (paragraphs and tables in body
   order), TXT and MD are supported too.
2. **Chunk.** Prose is cut into chunks of about 180 words with an overlap of 30 words. Tables are
   chunked by rows, and **the header row is repeated in every chunk**, so "30" always stays next to
   "Annual leave / Days per year".
3. **Embed.** Embeddings use `bge-small-en-v1.5` running **locally** (fastembed/ONNX, baked into the
   image). No document text leaves the server for indexing.
4. **Index.** Chunks are stored in Postgres with a pgvector HNSW index and a generated `tsvector`
   column for full-text search. `owner_id` and `version_id` are stored on every chunk.
5. **Promote.** A version becomes *current* only once it is fully indexed. This happens in one
   transaction with the document row locked, and the old version's chunks are deleted.
6. **Summarise.** A short summary and suggested questions are generated so users know what's inside
   documents other people wrote. Lines that look like prompt injection are flagged and shown to the
   user.

**Answering a question**
1. **Hybrid retrieval.** Vector similarity and Postgres full-text search are fused with Reciprocal
   Rank Fusion. **One SQL query** filters by `owner = me AND version is current`.
2. **Relevance gate.** If the best match scores below a calibrated threshold, the app refuses
   without calling the LLM ([calibration notes](docs/calibration.md)).
3. **Generate.** Claude receives the passages as numbered `<source>` blocks, marked as untrusted
   data. It must cite `[n]` for every claim or reply `NOT_FOUND`. The answer is streamed to the
   browser over Server-Sent Events.
4. **Verify.** An answer with no valid citations is turned into a refusal.
5. **Show the evidence.** Clicking `[n]` opens the passage. The sentence or table row that supports
   the claim is highlighted, and there is a link to open the PDF at that page.

**The six user quotes → what the product does**

| What users said | What Marginalia does |
|---|---|
| "A wrong answer is worse than no answer… show me where it came from" | Relevance gate, cite-or-refuse prompt, uncited answers are refused, page-level evidence panel with highlighting |
| "My documents are private" | Owner filter inside every query (including vector search), 404 (not 403) for other users' objects, files outside the web root and served only after an auth check, idempotency keys scoped per user, local embeddings |
| "I upload newer versions; don't answer from the old one" | Atomic version swap; old chunks are purged; a failed v2 keeps v1 live; an older version that finishes late is never promoted; old answers are flagged "from an older version" |
| "Long PDFs full of tables" | Table-aware parsing, header-repeating table chunks, page numbers on every chunk, background ingestion with live status, clear errors for scanned or corrupt files |
| "Half my documents were written by other people" | Summary and suggested questions per document; prompt-injection detection with a visible warning; sources treated as untrusted data in the prompt; no breaking out of `</source>` |
| "When I delete something, it should be gone" | Deletes the file, every version, the chunks and embeddings, **and redacts chat answers that quoted it**; account deletion wipes everything |

**Making it easy to use (UX round 2).** After the core was built I used it as a new user would and fixed what got in the way:
- **First minute:** documents get clean names ("ViralLens_Take-Home__Chat.pdf" becomes "ViralLens Take-Home Chat"), and two files with the same name are numbered. The home screen suggests questions from *your* documents, and one click asks them. You can drop files on any screen.
- **Suggested questions always work.** Each one is checked against the same relevance gate as a real question before it is shown. I found this while testing: a suggestion got "Not in your documents".
- **Chat:** attach files from the question box, Copy (with sources) and Ask again under every answer, "Ask next" follow-ups, and a jump-to-latest button. "Not in your documents" offers next steps (rephrase, search all documents, add the document).
- **Passages mode** (no API key) shows the best match first with only the matching sentence or table row, near-duplicates merged and the rest folded.
- **Documents list:** ask about, rename or delete a document from its row, filter by status (ready / reading / needs attention), and sort. A "ready – Ask about it" notice appears wherever you are when reading finishes.
- **Help and mobile:** press `?` for keyboard shortcuts. Every screen was checked at phone width.

**UX round 3** went through the screens round 2 didn't touch:
- **Sign-up:** errors appear when you leave a field or press the button, and focus jumps to the first problem. There is a live password checklist (at least 8 characters, not only numbers, not based on your email) and a Caps Lock warning. After logging in you return to the page you were on.
- **Chats:** grouped by Today / Yesterday / Previous 7 days / Earlier, searchable once there are more than six, and renamed or deleted from the sidebar.
- **Try it in one click:** an empty account offers four sample documents (a lease, a report full of tables, an 8-page manual, and a proposal with a hidden instruction aimed at AI). They go into your own private library, so a new user gets a sourced answer within seconds.
- **The document page answers questions:** ask right there (the chat is limited to that document), see your past chats about it, and see three suggestions with the rest folded.
- **Recovering from errors:** dead links to chats and documents say what happened and offer a way back. There is an offline banner. An expired session says "Your session ended" and returns you to the same page. Too many login attempts show a countdown instead of a bare error.
- **Found while testing:** short questions asked on the document page ("Are pets allowed?") were refused, because short questions embed weakly. A passage that contains every key word of the question now gets a small bonus at the relevance gate. Measured on 33 questions: wrong refusals went from 5/16 to 1/16, with no new wrong answers (`docs/calibration.md`). End-to-end tests also caught suggested questions that never appeared until a reload when the server was busy; fixed.

**Production concerns built in:** load balancing (nginx in front of 2 API replicas, with
transparent failover tested by killing a replica under traffic), rate limits (per IP at the edge and
for login/sign-up; per user for upload and ask; stored in Redis so they hold across replicas), and
**`Idempotency-Key`** on upload, new version and ask (including streaming). That means retries
never create duplicate documents or pay for the same question twice.

---

## 3. Decisions and trade-offs

- **Refuse rather than guess** (the decision I'd defend hardest). There are three independent
  gates: the retrieval threshold, the model's `NOT_FOUND`, and server-side citation checking. The
  cost is that some answerable but oddly phrased questions get refused. For people making real
  decisions, that's the right failure mode.
- **Postgres + pgvector instead of a separate vector database.** The owner filter sits in the same
  SQL as the similarity search, so isolation is easy to reason about and to test. It's also one less
  system to run. The trade-off is less raw vector-search scale than a dedicated vector store, which
  is fine well into millions of chunks.
- **Local embeddings.** Privacy (only the passages needed for an answer are ever sent out) and zero
  cost per upload. The trade-off is a slightly weaker model than the best hosted embedders and a
  larger Docker image (~1 GB).
- **Hybrid retrieval.** Pure vector search misses exact terms like clause numbers, product codes
  and names. Pure keyword search misses paraphrases. RRF combines them with no tuning.
- **Delete old-version chunks on promotion; keep the old files.** Answers can *never* come from an
  old version, but users can still view the version history. Old files can be deleted one by one.
- **Redact answers that quoted a deleted document.** "Gone" should include things derived from it.
  The trade-off is that chat history loses those answers, but the question stays.
- **JWT in localStorage.** It's simple and works with the SSE-over-fetch streaming. The trade-off is
  XSS exposure, which is reduced by a strict CSP and by having no third-party scripts. In production
  I'd move to httpOnly refresh cookies.
- **Celery + Redis** instead of in-request processing. Long PDFs never time out an upload, and a
  task can be retried and re-run safely (the ingest task is idempotent).
- **Passages mode with no API key.** Reviewers can run it without secrets, and it degrades
  gracefully if the LLM is down.

## 4. What I chose not to build (and why)

- **OCR for scanned PDFs.** It's heavy (Tesseract or a vision model) and the quality varies. I
  *detect* scanned files and explain clearly instead of indexing empty text.
- **Sharing and teams.** This is single-user privacy first. Sharing needs a proper ACL model and
  would be a different product decision.
- **Email verification and password reset.** They need an email provider. They're not core to the
  question-answering experience.
- **Re-ranking models and an evaluation dashboard.** Hybrid retrieval plus a calibrated gate gave
  good precision on my tests. A cross-encoder re-ranker would be the next step.
- **Per-user quotas and billing.** Rate limits cover abuse for now.
- **Encryption at rest beyond the disk or provider level.** This depends on where it's deployed.

## 5. Biggest risks

1. **Plausible but wrong answers.** These come from correct passages combined wrongly, such as
   mixing up two table rows. The evidence panel exists so users can check. An eval set of real
   question/answer pairs is the next thing I'd add.
2. **Data leaving the server.** Answering sends the relevant passages to the LLM provider. Some
   customers will need a self-hosted model, zero data retention or a region guarantee.
3. **Prompt injection** through uploaded documents. This is reduced (untrusted-data framing,
   detection, citation checks), not solved.
4. **Parsing quality.** Complex multi-page tables, multi-column layouts and scanned pages can still
   produce bad chunks. Bad input means bad answers.
5. **Passages mode picks by search order.** Without an API key, the "best match" comes from search ranking plus a conservative word-match check. It is right for most factual questions. For paraphrased ones ("notice to *end* the lease" when the clause says *terminate*) the right passage can be second. With an API key the model reads all top passages, so this goes away.
6. **Threshold drift.** The relevance gate is calibrated for one embedding model and English text.
   Other languages or domains need recalibration.
7. **Cost and latency** for very large uploads (embedding time) and long chats (LLM tokens).

---

## AI setup

I used Claude Code throughout. The rules it followed are in [`CLAUDE.md`](CLAUDE.md), the plan was
[`PLAN.md`](PLAN.md) (20 phases, each with tests and a commit), and
**[`docs/AI_NOTES.md`](docs/AI_NOTES.md)** describes where the AI was wrong and how I caught it.

## Repo layout

```
backend/   Django + DRF: accounts, documents (parsing, chunking, embeddings, ingest), chat (retrieval, LLM, SSE), core (limits, idempotency, logging)
frontend/  React + TypeScript + Tailwind (Vite); e2e/ Playwright tests
gateway/   nginx config (load balancer, SPA, security headers) + Dockerfile that builds the frontend
samples/   test documents (tables, versions, prompt injection)
docs/      calibration notes, AI notes
```
