# How I used AI on this project

**Tools:** Claude Code (CLI) as pair-programmer, with the instructions in [`CLAUDE.md`](../CLAUDE.md).
I wrote the plan (`PLAN.md`, 20 phases), and each phase ended with tests passing and a commit.
Every AI-written change was reviewed and covered by tests before committing.

## Where the AI was wrong, and how it was caught

### 1. Re-ingesting the current version deleted its own index (B7)
When adding version swapping, the AI wrote:

```python
if cur and cur.version_no >= v.version_no:
    Chunk.objects.filter(version=v).delete()   # "older version finished late"
```

The `>=` also matches **the current version itself**. So if Celery redelivered an ingest task
(which happens with `acks_late`), the document would silently lose all its chunks and stop
answering. It was caught by the idempotency test written in B5 (`test_reingest_is_idempotent`),
which failed as soon as B7 landed. Fix: return early when `cur.pk == v.pk`, use strict `>`.

### 2. Celery/redis version mismatch hidden by tests (B5)
Tests ran Celery in eager mode, so they passed, but the real worker crashed on start
(`kombu` needs `redis-py >= 6.1`, the AI had pinned 5.2.1). Caught only by the live smoke test
(upload → poll status). That also exposed a design bug: if the broker is down, the upload
returned 500 *after* saving the file. Fixed both, and added a `reprocess` endpoint and a test that
simulates the broker being down.

### 3. Over-complicated streaming hold-back (B6)
The first version of "don't show NOT_FOUND while streaming" was a tangle of prefix checks that
could duplicate text. I had it rewritten as a simple buffer-then-flush and added an SSE test that
asserts the concatenated deltas equal the final answer exactly.

## Prompts / rules given to the AI
See `CLAUDE.md` – the key rules were: every query must filter by owner; document text is
untrusted; never answer without citations; every phase ends with tests + a commit; no secrets in git.

### 4. The no-LLM summary repeated the injected instruction (F6)
The extractive fallback summary took "the first three sentences" of the document. For the
prompt-injection sample, that put *"IMPORTANT SYSTEM INSTRUCTION: ignore all previous
instructions…"* on the document page as if it were the summary. Tests didn't catch it because
they only checked that a summary existed. I caught it by looking at the UI screenshot. Fix: the
fallback skips sentences flagged by the injection detector, and the test now asserts the
summary contains the real content and not the injected text.

### 5. Highlighting silently did nothing in passages mode (F10)
The evidence panel highlights the sentence that matches the *answer sentence carrying `[n]`*. In
passages mode (no API key) there is no answer sentence, only a `**title**, page 3 [1]` header, so
nothing was highlighted. The UI looked fine and unit tests passed. The Playwright end-to-end test
caught it because it asserts a highlight is visible. Fix: in passages mode, highlight against the
user's question instead.

## How I checked AI output in general
- **Every phase had tests before moving on**, and the bugs above were caught by tests written in
  *earlier* phases (regression value).
- **Live smoke tests against the real Docker stack** after backend phases, because eager-mode
  Celery and mocked LLMs hide integration problems (see #2).
- **Screenshots of every UI phase**, because layout and copy problems don't show up in tests
  (see #4).
- **Measuring instead of guessing:** the relevance threshold was calibrated on real embeddings
  (`docs/calibration.md`), not picked by the AI.
