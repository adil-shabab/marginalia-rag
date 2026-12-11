from pathlib import Path

import pytest

from apps.documents.chunking import TARGET_WORDS, chunk_blocks
from apps.documents.parsing import Block, ParseError, parse

FIX = Path(__file__).parent / "fixtures"


def test_pdf_tables_and_pages():
    blocks, pages = parse(FIX / "acme-handbook-v1.pdf")
    assert pages == 3
    tables = [b for b in blocks if b.kind == "table"]
    assert len(tables) == 2
    leave = tables[0]
    assert leave.page == 2
    assert leave.header == ["Leave type", "Days per year", "Carry forward", "Approval"]
    assert ["Annual leave", "24", "Up to 10 days", "Manager"] in leave.rows
    texts = " ".join(b.text for b in blocks if b.kind == "text")
    assert "notice period of 60 days" in texts


def test_chunks_keep_header_and_pages():
    blocks, _ = parse(FIX / "acme-handbook-v1.pdf")
    chunks = chunk_blocks(blocks)
    table_chunks = [c for c in chunks if c.kind == "table"]
    assert all(c.text.startswith("| ") for c in table_chunks)
    annual = next(c for c in table_chunks if "Annual leave" in c.text)
    assert "Days per year" in annual.text and annual.page_start == 2
    notice = next(c for c in chunks if "notice period of 60" in c.text)
    assert notice.page_start <= 3 <= notice.page_end
    assert all(len(c.text.split()) <= TARGET_WORDS * 2 for c in chunks)
    assert [c.index for c in chunks] == list(range(len(chunks)))


def test_big_table_repeats_header():
    rows = [[f"Item {i}", str(i * 10), "some longer description words here"] for i in range(200)]
    chunks = chunk_blocks([Block("table", 5, header=["Item", "Price", "Notes"], rows=rows)])
    assert len(chunks) > 3
    assert all(c.text.startswith("| Item | Price | Notes |") for c in chunks)
    joined = "\n".join(c.text for c in chunks)
    assert all(f"| Item {i} |" in joined for i in range(200))


def test_long_text_overlap():
    text = " ".join(f"Sentence number {i} talks about topic {i}." for i in range(300))
    chunks = chunk_blocks([Block("text", 1, text=text)])
    assert len(chunks) > 5
    assert "Sentence number 299" in chunks[-1].text


def test_text_and_md(tmp_path):
    p = tmp_path / "a.md"
    p.write_text("# Title\n\nHello world. This is a note.")
    blocks, pages = parse(p)
    assert pages is None and "Hello world" in blocks[0].text


def test_scanned_or_empty_pdf_rejected(tmp_path):
    # A valid PDF with no text layer.
    p = tmp_path / "blank.pdf"
    p.write_bytes(
        b"%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj "
        b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"
    )
    with pytest.raises(ParseError, match="scanned"):
        parse(p)


def test_corrupt_pdf(tmp_path):
    p = tmp_path / "bad.pdf"
    p.write_bytes(b"%PDF-garbage")
    with pytest.raises(ParseError):
        parse(p)


def test_docx(tmp_path):
    import docx

    d = docx.Document()
    d.add_paragraph("Refund policy applies for 30 days.")
    t = d.add_table(rows=2, cols=2)
    t.rows[0].cells[0].text, t.rows[0].cells[1].text = "Plan", "Price"
    t.rows[1].cells[0].text, t.rows[1].cells[1].text = "Pro", "999"
    p = tmp_path / "x.docx"
    d.save(p)
    blocks, _ = parse(p)
    assert blocks[0].text.startswith("Refund")
    assert blocks[1].kind == "table" and blocks[1].rows == [["Pro", "999"]]
