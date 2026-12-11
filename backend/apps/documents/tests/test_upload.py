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
    assert doc["title"] == "Policy"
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


from apps.documents.services import clean_title  # noqa: E402


@pytest.mark.parametrize("name,expected", [
    ("ViralLens_Take-Home__Chat_With_Your_Documents.pdf", "ViralLens Take-Home Chat With Your Documents"),
    ("acme-handbook-v1.pdf", "Acme handbook v1"),
    ("Q3 report final.docx", "Q3 report final"),
    ("___.txt", "Untitled document"),
    ("01-lease-agreement.pdf", "Lease agreement"),
    ("2024 annual report.pdf", "2024 annual report"),
])
def test_clean_title(name, expected):
    assert clean_title(name) == expected


@pytest.mark.django_db
def test_same_name_uploads_are_numbered(client_a):
    from django.core.files.uploadedfile import SimpleUploadedFile
    titles = []
    for i in range(3):
        f = SimpleUploadedFile("notes.txt", f"Meeting notes number {i}, with enough text to be valid.".encode(), content_type="text/plain")
        titles.append(client_a.post("/api/documents", {"file": f}, format="multipart").json()["title"])
    assert titles == ["Notes", "Notes (2)", "Notes (3)"]
