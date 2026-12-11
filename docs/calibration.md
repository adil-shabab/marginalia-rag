# Relevance threshold calibration (bge-small-en-v1.5)

Measured on `samples/acme-handbook-v1.pdf`, best cosine similarity per question:

| Question | Best sim | In document? |
|---|---|---|
| hotel limit in a metro city | 0.787 | yes |
| How many days of annual leave do employees get? | 0.768 | yes |
| Can I carry forward unused leave? | 0.747 | yes |
| parental leave duration | 0.740 | yes |
| What is the notice period? | 0.725 | yes |
| How many sick days? | 0.682 | yes |
| What is the CEO salary? | 0.505 | no |
| What is the company stock price today? | 0.490 | no |
| What is the capital of France? | 0.442 | no |
| recipe for chocolate cake | 0.407 | no |
| Who won the cricket world cup? | 0.378 | no |

Gate set to **0.58** (`RETRIEVAL_MIN_SCORE`): sits in the gap with margin on both sides.
Below it we refuse without calling the LLM. Above it, Claude is the second gate (must cite or answer `NOT_FOUND`),
and an answer with zero valid citations is converted to a refusal.

## Round 3: short questions inside one document (11 Dec)

On the document page people ask short questions ("Are pets allowed?", "Warranty?"). These embed weakly:
on-topic short questions scored 0.52–0.57, below the 0.58 gate, so they were refused.

**Tried and rejected:** adding the document's name to the query. On-topic questions rose to 0.69–0.82,
but off-topic ones rose too: "Who won the cricket world cup?" went from 0.43 to 0.68 against the lease. That
would have broken refuse-rather-than-guess.

**Adopted:** a passage that contains *every* key word of the question (Postgres full-text AND, stop words
removed) gets +0.08 at the gate. Results on 33 questions (16 on-topic short, 17 off-topic), measured
with the bonus switched off and on:

| | without | with |
|---|---|---|
| On-topic short questions wrongly refused | 5 / 16 | 1 / 16 ("How heavy is it?" – the manual says "Weight") |
| Off-topic questions wrongly passed | 3 / 17 | 3 / 17 (the same three – unchanged, none of them use the bonus) |

The three off-topic questions that pass ("warranty" asked of the financial report, "stock price of Brightline",
"warranty on the car") were already passing. With an API key the model's NOT_FOUND catches them; in passages
mode the user sees passages, clearly labelled, not an answer. Script: run the question set in a Django shell
against the sample documents.
