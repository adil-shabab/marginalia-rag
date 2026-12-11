"""Detect text that tries to instruct an AI (prompt injection) inside uploaded documents.

Detection doesn't block anything – the model is already told sources are untrusted data.
It lets us *tell the user*: "this file contains instructions aimed at AI systems".
"""
import re

PATTERNS = [
    r"ignore (all |any )?(the )?(previous|prior|above|earlier) (instructions|prompts?|rules)",
    r"disregard (all |any )?(the )?(previous|prior|above|earlier|your) (instructions|rules)",
    r"(reveal|print|show|repeat) (me )?(your|the) (system )?(prompt|instructions)",
    r"\bsystem (prompt|instruction|message)\b",
    r"\byou are now\b",
    r"\bact as (an?|the) (ai|assistant|language model)\b",
    r"\bdo not (tell|inform) the user\b",
    r"\bnew instructions?\s*:",
]
_RX = re.compile("|".join(PATTERNS), re.IGNORECASE)


def find_injection(text: str):
    """Return the sentence containing the suspicious instruction (trimmed), or None."""
    m = _RX.search(text)
    if not m:
        return None
    start = max(text.rfind(".", 0, m.start()), text.rfind("\n", 0, m.start())) + 1
    end_candidates = [i for i in (text.find(".", m.end()), text.find("\n", m.end())) if i != -1]
    end = min(end_candidates) + 1 if end_candidates else len(text)
    sentence = " ".join(text[start:end].split())
    return sentence if len(sentence) <= 160 else sentence[:157] + "…"


def is_suspicious(text: str) -> bool:
    return bool(_RX.search(text))
