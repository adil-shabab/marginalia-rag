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
