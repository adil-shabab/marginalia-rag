"""Turn uploaded files into ordered blocks of text and tables, each tagged with its page.

Tables are kept as structured rows so the chunker can repeat the header row in every
chunk – a number like "30" is useless without knowing it is "Annual leave / Days per year".
"""
from dataclasses import dataclass, field
from pathlib import Path


class ParseError(Exception):
    """User-facing reason a file could not be read."""


@dataclass
class Block:
    kind: str  # "text" | "table"
    page: int | None
    text: str = ""
    header: list[str] = field(default_factory=list)
    rows: list[list[str]] = field(default_factory=list)


def _clean(cell) -> str:
    return " ".join(str(cell or "").split()).replace("|", "\\|")


def _table_block(raw, page):
    rows = [[_clean(c) for c in r] for r in raw if r and any((c or "").strip() for c in r)]
    if not rows:
        return None
    return Block("table", page, header=rows[0], rows=rows[1:])


def parse_pdf(path: Path):
    import pdfplumber

    blocks, total_chars, pages = [], 0, 0
    try:
        pdf = pdfplumber.open(path)
    except Exception as e:  # corrupted / encrypted
        raise ParseError("This PDF could not be opened (it may be corrupted or password-protected).") from e
    with pdf:
        pages = len(pdf.pages)
        for i, page in enumerate(pdf.pages, start=1):
            tables = sorted(page.find_tables(), key=lambda t: t.bbox[1])
            top = 0
            # Walk down the page: text region above each table, then the table itself – keeps reading order.
            for t in tables:
                x0, t_top, x1, t_bottom = t.bbox
                if t_top > top:
                    text = page.crop((0, top, page.width, t_top)).extract_text() or ""
                    if text.strip():
                        blocks.append(Block("text", i, text=text.strip()))
                        total_chars += len(text)
                tb = _table_block(t.extract(), i)
                if tb:
                    blocks.append(tb)
                    total_chars += sum(len(c) for r in tb.rows for c in r)
                top = max(top, t_bottom)
            if top < page.height:
                text = page.crop((0, top, page.width, page.height)).extract_text() or ""
                if text.strip():
                    blocks.append(Block("text", i, text=text.strip()))
                    total_chars += len(text)
    if total_chars < 20:
        raise ParseError(
            "No selectable text found. This looks like a scanned PDF – OCR isn't supported yet, "
            "please upload a text-based PDF."
        )
    return blocks, pages


def parse_docx(path: Path):
    import docx
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    try:
        d = docx.Document(str(path))
    except Exception as e:
        raise ParseError("This Word file could not be opened.") from e
    blocks, buf = [], []
    for child in d.element.body.iterchildren():
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "p":
            t = Paragraph(child, d).text.strip()
            if t:
                buf.append(t)
        elif tag == "tbl":
            if buf:
                blocks.append(Block("text", None, text="\n".join(buf)))
                buf = []
            tb = _table_block([[c.text for c in r.cells] for r in Table(child, d).rows], None)
            if tb:
                blocks.append(tb)
    if buf:
        blocks.append(Block("text", None, text="\n".join(buf)))
    if not blocks:
        raise ParseError("This Word file has no text.")
    return blocks, None


def parse_text(path: Path):
    raw = path.read_bytes()
    for enc in ("utf-8", "utf-16", "latin-1"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if not text.strip():
        raise ParseError("This file has no text.")
    return [Block("text", None, text=text.strip())], None


def parse(path: Path):
    ext = path.suffix.lower()
    if ext == ".pdf":
        return parse_pdf(path)
    if ext == ".docx":
        return parse_docx(path)
    if ext in (".txt", ".md"):
        return parse_text(path)
    raise ParseError(f"Unsupported file type {ext}")
