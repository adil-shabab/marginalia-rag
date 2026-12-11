from pathlib import Path

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.chat import llm
from apps.chat.models import Message
from apps.chat.retrieval import search
from apps.documents.models import Chunk, Document, DocumentVersion

pytestmark = pytest.mark.django_db(transaction=True)
FIX = Path(__file__).parent / "fixtures"


@pytest.fixture(autouse=True)
def media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    settings.RETRIEVAL_MIN_SCORE = 0.2
    return tmp_path


def pdf(name):
    return SimpleUploadedFile(name, (FIX / name).read_bytes(), content_type="application/pdf")


def test_new_version_replaces_old_in_answers(client_a, user):
    doc = client_a.post("/api/documents", {"file": pdf("acme-handbook-v1.pdf")}, format="multipart").json()
    text = " ".join(h.chunk.text for h in search(user, "annual leave days per year"))
    assert "| Annual leave | 24 |" in text
    r = client_a.post(f"/api/documents/{doc['id']}/versions", {"file": pdf("acme-handbook-v2.pdf")}, format="multipart")
    assert r.status_code == 201 and r.json()["version_no"] == 2
    hits = search(user, "annual leave days per year")
    text = " ".join(h.chunk.text for h in hits)
    assert "| Annual leave | 30 |" in text and "| Annual leave | 24 |" not in text
    assert {h.chunk.version.version_no for h in hits} == {2}
    v1 = DocumentVersion.objects.get(document_id=doc["id"], version_no=1)
    assert not v1.is_current and not Chunk.objects.filter(version=v1).exists()
    detail = client_a.get(f"/api/documents/{doc['id']}").json()
    assert detail["current"]["version_no"] == 2 and len(detail["versions"]) == 2


def test_failed_new_version_keeps_old_current(client_a, user):
    doc = client_a.post("/api/documents", {"file": pdf("acme-handbook-v1.pdf")}, format="multipart").json()
    blank = (b"%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj "
             b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF")
    client_a.post(f"/api/documents/{doc['id']}/versions",
                  {"file": SimpleUploadedFile("x.pdf", blank, content_type="application/pdf")}, format="multipart")
    detail = client_a.get(f"/api/documents/{doc['id']}").json()
    assert detail["latest"]["status"] == "failed" and detail["current"]["version_no"] == 1
    assert search(user, "annual leave")


def test_older_version_finishing_late_is_not_promoted(client_a, user):
    from apps.documents import services
    from apps.documents.tasks import ingest_version

    doc = client_a.post("/api/documents", {"file": pdf("acme-handbook-v1.pdf")}, format="multipart").json()
    d = Document.objects.get(pk=doc["id"])
    v2 = services.add_version(d, pdf("acme-handbook-v2.pdf"))
    v1 = DocumentVersion.objects.get(document=d, version_no=1)
    # simulate v1 being re-delivered after v2 became current
    DocumentVersion.objects.filter(pk=v1.pk).update(status="processing")
    ingest_version(str(v1.pk))
    assert DocumentVersion.objects.get(pk=v2.pk).is_current
    assert not Chunk.objects.filter(version=v1).exists()
    assert DocumentVersion.objects.filter(document=d, is_current=True).count() == 1


def test_delete_removes_everything(client_a, user, media, monkeypatch):
    doc = client_a.post("/api/documents", {"file": pdf("acme-handbook-v1.pdf")}, format="multipart").json()
    client_a.post(f"/api/documents/{doc['id']}/versions", {"file": pdf("acme-handbook-v2.pdf")}, format="multipart")
    files = list(Path(media).rglob("*.pdf"))
    assert len(files) == 2
    monkeypatch.setattr(llm, "llm_enabled", lambda: True)
    monkeypatch.setattr(llm, "stream_answer", lambda q, h, hist: iter(["30 days [1]."]))
    conv = client_a.post("/api/chat/conversations", {}, format="json").json()["id"]
    client_a.post(f"/api/chat/conversations/{conv}/ask", {"question": "annual leave days", "stream": False}, format="json")

    assert client_a.delete(f"/api/documents/{doc['id']}").status_code == 204
    assert not Document.objects.filter(pk=doc["id"]).exists()
    assert not DocumentVersion.objects.filter(document_id=doc["id"]).exists()
    assert not Chunk.objects.filter(document_id=doc["id"]).exists()
    assert list(Path(media).rglob("*.pdf")) == []
    assert search(user, "annual leave days") == []
    answer = Message.objects.get(conversation_id=conv, role="assistant")
    assert answer.status == "redacted" and answer.citations == [] and "30 days" not in answer.content


def test_delete_old_version_only(client_a):
    doc = client_a.post("/api/documents", {"file": pdf("acme-handbook-v1.pdf")}, format="multipart").json()
    client_a.post(f"/api/documents/{doc['id']}/versions", {"file": pdf("acme-handbook-v2.pdf")}, format="multipart")
    versions = client_a.get(f"/api/documents/{doc['id']}").json()["versions"]
    cur = next(v for v in versions if v["is_current"])
    old = next(v for v in versions if not v["is_current"])
    assert client_a.delete(f"/api/documents/{doc['id']}/versions/{cur['id']}").status_code == 409
    assert client_a.delete(f"/api/documents/{doc['id']}/versions/{old['id']}").status_code == 204
    assert len(client_a.get(f"/api/documents/{doc['id']}").json()["versions"]) == 1


def test_outdated_citation_flag(client_a, monkeypatch):
    doc = client_a.post("/api/documents", {"file": pdf("acme-handbook-v1.pdf")}, format="multipart").json()
    monkeypatch.setattr(llm, "llm_enabled", lambda: True)
    monkeypatch.setattr(llm, "stream_answer", lambda q, h, hist: iter(["24 days [1]."]))
    conv = client_a.post("/api/chat/conversations", {}, format="json").json()["id"]
    client_a.post(f"/api/chat/conversations/{conv}/ask", {"question": "annual leave days", "stream": False}, format="json")
    client_a.post(f"/api/documents/{doc['id']}/versions", {"file": pdf("acme-handbook-v2.pdf")}, format="multipart")
    msgs = client_a.get(f"/api/chat/conversations/{conv}").json()["messages"]
    assert msgs[1]["citations"][0]["outdated"] is True


def test_delete_account_removes_files(client_a, user, media):
    client_a.post("/api/documents", {"file": pdf("acme-handbook-v1.pdf")}, format="multipart")
    assert client_a.delete("/api/auth/me").status_code == 204
    assert list(Path(media).rglob("*.pdf")) == []
    assert not Chunk.objects.exists()
