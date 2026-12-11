"""Split blocks into retrieval-sized chunks that keep page numbers and table headers."""
import re
from dataclasses import dataclass

TARGET_WORDS = 180  # ≈ 250 tokens – fits the embedding model and keeps citations precise
OVERLAP_WORDS = 30


@dataclass
class Chunk:
    index: int
    text: str
    page_start: int | None
    page_end: int | None
    kind: str


def _md_table(header, rows):
    lines = ["| " + " | ".join(header) + " |", "|" + "---|" * len(header)]
    lines += ["| " + " | ".join(r) + " |" for r in rows]
    return "\n".join(lines)


def _split_sentences(text):
    parts = re.split(r"(?<=[.!?])\s+|\n{2,}", text)
    return [p.strip() for p in parts if p.strip()]


def chunk_blocks(blocks):
    out = []
    buf, buf_words, buf_pages = [], 0, []

    def flush():
        nonlocal buf, buf_words, buf_pages
        if buf:
            pages = [p for p in buf_pages if p is not None]
            out.append(Chunk(len(out), " ".join(buf), min(pages, default=None), max(pages, default=None), "text"))
            # Carry an overlap tail so an answer that straddles a boundary is still retrievable.
            tail, words = [], 0
            for s, p in reversed(list(zip(buf, buf_pages))):
                words += len(s.split())
                if words > OVERLAP_WORDS:
                    break
                tail.insert(0, (s, p))
            buf = [s for s, _ in tail]
            buf_pages = [p for _, p in tail]
            buf_words = sum(len(s.split()) for s in buf)

    for b in blocks:
        if b.kind == "table":
            flush()
            buf, buf_words, buf_pages = [], 0, []
            group, words = [], 0
            for row in b.rows or [[]]:
                rw = sum(len(c.split()) for c in row) + len(b.header)
                if group and words + rw > TARGET_WORDS:
                    out.append(Chunk(len(out), _md_table(b.header, group), b.page, b.page, "table"))
                    group, words = [], 0
                if row:
                    group.append(row)
                    words += rw
            if group or not b.rows:
                out.append(Chunk(len(out), _md_table(b.header, group), b.page, b.page, "table"))
            continue
        for sent in _split_sentences(b.text):
            words = sent.split()
            # Very long "sentences" (no punctuation) get hard-split.
            pieces = [" ".join(words[i:i + TARGET_WORDS]) for i in range(0, len(words), TARGET_WORDS)] or [sent]
            for piece in pieces:
                n = len(piece.split())
                if buf_words + n > TARGET_WORDS and buf_words > OVERLAP_WORDS:
                    flush()
                buf.append(piece)
                buf_pages.append(b.page)
                buf_words += n
    if buf:
        pages = [p for p in buf_pages if p is not None]
        # Skip a trailing chunk that is only the overlap of the previous one.
        if not out or out[-1].kind != "text" or not out[-1].text.endswith(" ".join(buf)):
            out.append(Chunk(len(out), " ".join(buf), min(pages, default=None), max(pages, default=None), "text"))
    return out
