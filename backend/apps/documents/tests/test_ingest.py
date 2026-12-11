import shutil
from pathlib import Path

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.documents.models import Chunk, DocumentVersion

pytestmark = pytest.mark.django_db(transaction=True)
FIX = Path(__file__).parent / "fixtures"


@pytest.fixture(autouse=True)
def media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path


def upload(client, name, data=None, ctype="application/pdf"):
    data = data if data is not None else (FIX / name).read_bytes()
    r = client.post("/api/documents", {"file": SimpleUploadedFile(name, data, content_type=ctype)}, format="multipart")
    assert r.status_code == 201, r.json()
    return r.json()


def test_pdf_ingested_to_ready(client_a):
    doc = upload(client_a, "acme-handbook-v1.pdf")
    v = DocumentVersion.objects.get(document_id=doc["id"])
    assert v.status == "ready", v.error
    assert v.is_current and v.page_count == 3 and v.chunk_count > 3
    chunks = Chunk.objects.filter(version=v)
    assert chunks.count() == v.chunk_count
    assert all(c.owner_id == v.owner_id for c in chunks)
    assert chunks.filter(kind="table").exists()
    detail = client_a.get(f"/api/documents/{doc['id']}").json()
    assert detail["current"]["status"] == "ready"


def test_scanned_pdf_fails_with_reason(client_a):
    blank = (b"%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj "
             b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF")
    doc = upload(client_a, "scan.pdf", blank)
    v = DocumentVersion.objects.get(document_id=doc["id"])
    assert v.status == "failed" and "scanned" in v.error
    assert not v.is_current


def test_reingest_is_idempotent(client_a):
    from apps.documents.tasks import ingest_version

    doc = upload(client_a, "acme-handbook-v1.pdf")
    v = DocumentVersion.objects.get(document_id=doc["id"])
    n = v.chunk_count
    DocumentVersion.objects.filter(pk=v.pk).update(status="processing")
    assert ingest_version(str(v.pk)) == "ready"
    assert Chunk.objects.filter(version=v).count() == n


def test_missing_version_is_noop():
    from apps.documents.tasks import ingest_version

    assert ingest_version("00000000-0000-0000-0000-000000000000") == "gone"


def test_broker_down_upload_still_succeeds_and_reprocess(client_a, monkeypatch):
    from apps.documents import tasks

    def boom(*a, **k):
        raise ConnectionError("broker down")

    monkeypatch.setattr(tasks.ingest_version, "delay", boom)
    doc = upload(client_a, "acme-handbook-v1.pdf")
    v = DocumentVersion.objects.get(document_id=doc["id"])
    assert v.status == "queued"
    monkeypatch.undo()
    r = client_a.post(f"/api/documents/{doc['id']}/reprocess")
    assert r.status_code == 202
    v.refresh_from_db()
    assert v.status == "ready"
    assert client_a.post(f"/api/documents/{doc['id']}/reprocess").status_code == 409
