import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

pytestmark = pytest.mark.django_db


def txt(name="policy.txt", body=b"Leave policy: employees get 24 days of paid leave."):
    return SimpleUploadedFile(name, body, content_type="text/plain")


@pytest.fixture(autouse=True)
def media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path


def test_upload_list_detail(client_a):
    r = client_a.post("/api/documents", {"file": txt()}, format="multipart")
    assert r.status_code == 201, r.json()
    doc = r.json()
    assert doc["title"] == "policy"
    assert doc["versions"][0]["version_no"] == 1
    assert len(client_a.get("/api/documents").json()) == 1
    assert client_a.get(f"/api/documents/{doc['id']}").status_code == 200


def test_isolation_between_users(client_a, client_b):
    doc = client_a.post("/api/documents", {"file": txt()}, format="multipart").json()
    assert client_b.get("/api/documents").json() == []
    for method, url in [
        ("get", f"/api/documents/{doc['id']}"),
        ("get", f"/api/documents/{doc['id']}/file"),
        ("patch", f"/api/documents/{doc['id']}"),
        ("delete", f"/api/documents/{doc['id']}"),
    ]:
        assert getattr(client_b, method)(url).status_code == 404, (method, url)
    r = client_b.post(f"/api/documents/{doc['id']}/versions", {"file": txt()}, format="multipart")
    assert r.status_code == 404


def test_rejects_bad_files(client_a):
    bad = [
        SimpleUploadedFile("x.exe", b"MZ...", content_type="application/octet-stream"),
        SimpleUploadedFile("fake.pdf", b"not a pdf at all", content_type="application/pdf"),
        SimpleUploadedFile("empty.txt", b"", content_type="text/plain"),
    ]
    for f in bad:
        r = client_a.post("/api/documents", {"file": f}, format="multipart")
        assert r.status_code == 400, f.name
        assert "file" in r.json()["error"]["fields"]
    assert client_a.post("/api/documents", {}, format="multipart").status_code == 400


def test_download_own_file(client_a):
    doc = client_a.post("/api/documents", {"file": txt()}, format="multipart").json()
    r = client_a.get(f"/api/documents/{doc['id']}/file")
    assert r.status_code == 200
    assert b"24 days" in b"".join(r.streaming_content)


def test_rename(client_a):
    doc = client_a.post("/api/documents", {"file": txt()}, format="multipart").json()
    r = client_a.patch(f"/api/documents/{doc['id']}", {"title": "HR Leave Policy"}, format="json")
    assert r.json()["title"] == "HR Leave Policy"
