import threading
from pathlib import Path

import pytest
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.settings import api_settings

from apps.chat import llm
from apps.documents.models import Document

pytestmark = pytest.mark.django_db(transaction=True)
FIX = Path(__file__).parents[1] / "documents" / "tests" / "fixtures"


@pytest.fixture(autouse=True)
def media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    settings.RETRIEVAL_MIN_SCORE = 0.2


@pytest.fixture
def rates(monkeypatch):
    def set_rates(**r):
        merged = {**api_settings.DEFAULT_THROTTLE_RATES, **r}
        from rest_framework.throttling import SimpleRateThrottle

        monkeypatch.setattr(SimpleRateThrottle, "THROTTLE_RATES", merged)
    return set_rates


def pdf(name="acme-handbook-v1.pdf"):
    return SimpleUploadedFile(name, (FIX / name).read_bytes(), content_type="application/pdf")


def test_login_rate_limited(api, rates):
    rates(auth="3/min")
    codes = [api.post("/api/auth/login", {"email": "x@y.com", "password": "nope-nope"}, format="json").status_code
             for _ in range(4)]
    assert codes == [400, 400, 400, 429]
    r = api.post("/api/auth/login", {"email": "x@y.com", "password": "nope-nope"}, format="json")
    assert r.json()["error"]["code"] == "rate_limited" and int(r["Retry-After"]) > 0


def test_ask_rate_limited_per_user(client_a, client_b, rates):
    rates(ask="2/min")
    ca = client_a.post("/api/chat/conversations", {}, format="json").json()["id"]
    cb = client_b.post("/api/chat/conversations", {}, format="json").json()["id"]
    q = {"question": "hello", "stream": False}
    codes = [client_a.post(f"/api/chat/conversations/{ca}/ask", q, format="json").status_code for _ in range(3)]
    assert codes == [200, 200, 429]
    # another user is unaffected
    assert client_b.post(f"/api/chat/conversations/{cb}/ask", q, format="json").status_code == 200


def test_upload_idempotent_replay(client_a):
    h = {"HTTP_IDEMPOTENCY_KEY": "upload-123"}
    r1 = client_a.post("/api/documents", {"file": pdf()}, format="multipart", **h)
    r2 = client_a.post("/api/documents", {"file": pdf()}, format="multipart", **h)
    assert r1.status_code == r2.status_code == 201
    assert r1.json()["id"] == r2.json()["id"]
    assert r2["Idempotent-Replayed"] == "true"
    assert Document.objects.count() == 1
    # same key, different file → rejected
    r3 = client_a.post("/api/documents", {"file": pdf("acme-handbook-v2.pdf")}, format="multipart", **h)
    assert r3.status_code == 422
    # without a key, a second upload is a new document (and flagged as a duplicate)
    r4 = client_a.post("/api/documents", {"file": pdf()}, format="multipart")
    assert r4.status_code == 201 and r4.json()["duplicate_of"]["id"] == r1.json()["id"]


def test_idempotency_keys_are_per_user(client_a, client_b):
    h = {"HTTP_IDEMPOTENCY_KEY": "same-key"}
    a = client_a.post("/api/documents", {"file": pdf()}, format="multipart", **h).json()
    b = client_b.post("/api/documents", {"file": pdf()}, format="multipart", **h).json()
    assert a["id"] != b["id"]


def test_in_progress_conflict(client_a, user):
    key = f"idem:{user.pk}:POST:/api/documents:busy"
    cache.add(key + ":lock", 1, 60)
    r = client_a.post("/api/documents", {"file": pdf()}, format="multipart", HTTP_IDEMPOTENCY_KEY="busy")
    assert r.status_code == 409 and r.json()["error"]["code"] == "request_in_progress"


def test_ask_idempotent_streaming_then_replay(client_a, monkeypatch):
    client_a.post("/api/documents", {"file": pdf()}, format="multipart")
    calls = []
    monkeypatch.setattr(llm, "llm_enabled", lambda: True)

    def fake(q, h, hist):
        calls.append(q)
        yield "24 days [1]."

    monkeypatch.setattr(llm, "stream_answer", fake)
    conv = client_a.post("/api/chat/conversations", {}, format="json").json()["id"]
    url = f"/api/chat/conversations/{conv}/ask"
    r1 = client_a.post(url, {"question": "annual leave days"}, format="json", HTTP_IDEMPOTENCY_KEY="q1")
    b"".join(r1.streaming_content)
    r2 = client_a.post(url, {"question": "annual leave days"}, format="json", HTTP_IDEMPOTENCY_KEY="q1")
    assert r2.status_code == 200 and r2["Idempotent-Replayed"] == "true"
    assert r2.json()["content"] == "24 days [1]."
    assert len(calls) == 1
    assert len(client_a.get(f"/api/chat/conversations/{conv}").json()["messages"]) == 2


def test_identical_new_version_rejected(client_a):
    doc = client_a.post("/api/documents", {"file": pdf()}, format="multipart").json()
    r = client_a.post(f"/api/documents/{doc['id']}/versions", {"file": pdf()}, format="multipart")
    assert r.status_code == 409 and r.json()["error"]["code"] == "identical_version"


def test_concurrent_new_versions_get_unique_numbers(client_a):
    from apps.accounts.models import User
    from apps.documents import services

    doc = client_a.post("/api/documents", {"file": pdf()}, format="multipart").json()
    d = Document.objects.get(pk=doc["id"])
    errors, nums = [], []

    def run(i):
        from django.db import connection

        try:
            body = (FIX / "acme-handbook-v2.pdf").read_bytes() + f"\n%{i}".encode()
            v = services.add_version(d, SimpleUploadedFile(f"v{i}.pdf", body, content_type="application/pdf"))
            nums.append(v.version_no)
        except Exception as e:  # pragma: no cover
            errors.append(e)
        finally:
            connection.close()

    ts = [threading.Thread(target=run, args=(i,)) for i in range(4)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert not errors and sorted(nums) == [2, 3, 4, 5]
    assert User.objects.count() >= 1
