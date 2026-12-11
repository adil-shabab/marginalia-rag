import json
from pathlib import Path

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.chat import llm

pytestmark = pytest.mark.django_db(transaction=True)
FIX = Path(__file__).parents[2] / "documents" / "tests" / "fixtures"


@pytest.fixture(autouse=True)
def media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    settings.RETRIEVAL_MIN_SCORE = 0.2  # hash embeddings in tests are lower-scale than bge


def upload(client, name):
    f = SimpleUploadedFile(name, (FIX / name).read_bytes(), content_type="application/pdf")
    return client.post("/api/documents", {"file": f}, format="multipart").json()


def ask(client, conv_id, q):
    r = client.post(f"/api/chat/conversations/{conv_id}/ask", {"question": q, "stream": False}, format="json")
    assert r.status_code == 200, r.content
    return r.json()


def new_conv(client, **kw):
    return client.post("/api/chat/conversations", kw, format="json").json()["id"]


def fake_llm(monkeypatch, reply_fn):
    monkeypatch.setattr(llm, "llm_enabled", lambda: True)
    calls = []

    def fake(question, hits, history):
        calls.append({"question": question, "sources": llm.format_sources(hits), "history": history})
        yield from reply_fn(question, hits)

    monkeypatch.setattr(llm, "stream_answer", fake)
    return calls


def test_answer_with_citations(client_a, monkeypatch):
    upload(client_a, "acme-handbook-v1.pdf")
    calls = fake_llm(monkeypatch, lambda q, hits: iter(["Annual leave is ", "24 days per year [1]."]))
    m = ask(client_a, new_conv(client_a), "How many days of annual leave do employees get?")
    assert m["status"] == "answered"
    assert m["content"].endswith("[1].")
    c = m["citations"][0]
    assert c["n"] == 1 and c["document_title"] == "Acme handbook v1" and c["page_start"]
    # Sources given to the model are wrapped as untrusted <source> blocks and contain the table row.
    assert '<source id="1"' in calls[0]["sources"]
    assert "Annual leave" in calls[0]["sources"]


def test_not_found_from_model(client_a, monkeypatch):
    upload(client_a, "acme-handbook-v1.pdf")
    fake_llm(monkeypatch, lambda q, hits: iter(["NOT_", "FOUND"]))
    m = ask(client_a, new_conv(client_a), "What leave do employees get for travel?")
    assert m["status"] == "not_found" and m["citations"] == []
    assert "couldn't find" in m["content"]


def test_uncited_answer_is_refused(client_a, monkeypatch):
    upload(client_a, "acme-handbook-v1.pdf")
    fake_llm(monkeypatch, lambda q, hits: iter(["Probably about 20 days."]))
    m = ask(client_a, new_conv(client_a), "How many days of annual leave?")
    assert m["status"] == "not_found"


def test_irrelevant_question_refused_without_calling_llm(client_a, monkeypatch, settings):
    settings.RETRIEVAL_MIN_SCORE = 0.5
    upload(client_a, "acme-handbook-v1.pdf")
    calls = fake_llm(monkeypatch, lambda q, hits: iter(["should not be called [1]"]))
    m = ask(client_a, new_conv(client_a), "Quantum chromodynamics gluon lattice simulation")
    assert m["status"] == "not_found"
    assert calls == []


def test_no_documents(client_a):
    m = ask(client_a, new_conv(client_a), "Anything?")
    assert m["status"] == "not_found" and "haven't uploaded" in m["content"]


def test_extractive_mode_without_api_key(client_a):
    upload(client_a, "acme-handbook-v1.pdf")
    m = ask(client_a, new_conv(client_a), "What is the notice period when an employee resigns?")
    assert m["status"] == "extractive"
    assert m["citations"] and "[1]" in m["content"]
    assert "**Acme handbook v1**, page" in m["content"]


def test_isolation_in_retrieval(client_a, client_b, monkeypatch):
    upload(client_a, "acme-handbook-v1.pdf")
    calls = fake_llm(monkeypatch, lambda q, hits: iter(["x [1]"]))
    m = ask(client_b, new_conv(client_b), "How many days of annual leave do employees get?")
    assert m["status"] == "not_found" and calls == []
    # and B cannot read or ask in A's conversation
    conv_a = new_conv(client_a)
    assert client_b.get(f"/api/chat/conversations/{conv_a}").status_code == 404
    r = client_b.post(f"/api/chat/conversations/{conv_a}/ask", {"question": "hi", "stream": False}, format="json")
    assert r.status_code == 404


def test_scope_validation(client_a, client_b):
    doc = upload(client_a, "acme-handbook-v1.pdf")
    r = client_b.post("/api/chat/conversations", {"document_ids": [doc["id"]]}, format="json")
    assert r.status_code == 400
    r = client_a.post("/api/chat/conversations", {"document_ids": [doc["id"]]}, format="json")
    assert r.status_code == 201


def test_streaming_sse(client_a, monkeypatch):
    upload(client_a, "acme-handbook-v1.pdf")
    fake_llm(monkeypatch, lambda q, hits: iter(["The notice ", "period is 60 days [1]."]))
    conv = new_conv(client_a)
    r = client_a.post(f"/api/chat/conversations/{conv}/ask", {"question": "What is the notice period?"}, format="json")
    assert r["Content-Type"] == "text/event-stream"
    body = b"".join(r.streaming_content).decode()
    events = [line[7:] for line in body.splitlines() if line.startswith("event: ")]
    assert events[0] == "meta" and "sources" in events and events[-1] == "done"
    deltas = "".join(json.loads(b.split("data: ", 1)[1])["text"] for b in body.split("\n\n") if b.startswith("event: delta"))
    assert deltas == "The notice period is 60 days [1]."
    detail = client_a.get(f"/api/chat/conversations/{conv}").json()
    assert [m["role"] for m in detail["messages"]] == ["user", "assistant"]
    assert detail["title"] == "What is the notice period?"


def test_followup_uses_history(client_a, monkeypatch):
    upload(client_a, "acme-handbook-v1.pdf")
    calls = fake_llm(monkeypatch, lambda q, hits: iter(["Answer here [1]."]))
    conv = new_conv(client_a)
    ask(client_a, conv, "How many days of annual leave do employees get?")
    ask(client_a, conv, "And sick leave?")
    assert calls[1]["history"][0][0].startswith("How many days")


def _hit(sim, all_terms=False, keyword=False):
    from apps.chat.retrieval import Hit
    return Hit(chunk=None, similarity=sim, keyword=keyword, score=0, all_terms=all_terms)


def test_gate_accepts_short_question_when_passage_has_every_key_word(settings):
    from apps.chat.retrieval import relevant
    settings.RETRIEVAL_MIN_SCORE = 0.58
    assert relevant([_hit(0.54, all_terms=True)])            # "Are pets allowed?" -> "Pets are allowed with consent"
    assert not relevant([_hit(0.54)])                        # same score, words not there -> refuse
    assert not relevant([_hit(0.49, all_terms=True)])        # the bonus is small: weak matches still refused


def test_key_terms_drop_question_words_keep_codes():
    from apps.chat.retrieval import _key_terms
    assert _key_terms("What is E4?") == ["E4"]
    assert _key_terms("Are pets allowed in the flat?") == ["pets", "allowed", "flat"]
