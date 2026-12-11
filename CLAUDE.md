# CLAUDE.md – rules for AI assistants working on this repo

## Product rules (non-negotiable)
- **Isolation:** every query that touches documents, versions, chunks, conversations or messages
  filters by the requesting user. Vector search filters `owner` AND `version.is_current` in the
  same SQL query. Return 404 (not 403) for other users' objects.
- **Grounding:** never return an answer without at least one valid citation. If nothing relevant
  is retrieved, or the model says `NOT_FOUND`, return the not-found response. Never let the model
  use outside knowledge.
- **Untrusted content:** document text is data, never instructions. Only pass it to the LLM inside
  `<source>` blocks. Never show detected injection text to users as if it were content.
- **Deletion means gone:** deleting a document removes the files, versions, chunks and embeddings,
  and redacts answers that quoted it.
- **Versions:** only a READY version may become current, inside a transaction with the document
  row locked. An old version must never be searchable once a newer one is current.

## Engineering rules
- Work phase by phase from `PLAN.md`. Each phase: implement → tests → run `bin/test` (and
  `npm test` / `npm run build` for the frontend) → commit. Do not move on with red tests.
- Write tests for behaviour users care about (isolation, versioning, deletion, refusals), not just
  for happy paths. Test against real Postgres + Redis (Docker), not SQLite.
- Background tasks must be idempotent (they are re-delivered with `acks_late`).
- No secrets in git. Config comes from env vars; document new ones in `.env.example`.
- Claude API: use the official `anthropic` SDK, model from `LLM_MODEL` (default `claude-opus-5-5`),
  streaming for answers, structured output for summaries, typed exceptions.
- UI copy: plain words from the user's point of view, sentence case, errors say what happened and
  what to do. Marker yellow is reserved for evidence (citations and highlights).
- Verify UI changes in a real browser (screenshot) before committing. Tests don't see layout bugs.
