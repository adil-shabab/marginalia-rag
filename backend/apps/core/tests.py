import pytest


@pytest.mark.django_db
def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["checks"] == {"db": "ok", "redis": "ok"}
    assert r["X-Served-By"]
    assert r["X-Request-ID"]
