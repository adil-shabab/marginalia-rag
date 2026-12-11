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
    m = _RX.search(text)
    return m.group(0) if m else None
