import pytest

pytestmark = pytest.mark.django_db


def test_signup_login_me(api):
    r = api.post("/api/auth/signup", {"email": "New@Example.com", "password": "s3cure-pass!", "name": "Ann"}, format="json")
    assert r.status_code == 201, r.json()
    assert r.json()["user"]["email"] == "new@example.com"
    r = api.post("/api/auth/login", {"email": "new@example.com", "password": "s3cure-pass!"}, format="json")
    assert r.status_code == 200
    access = r.json()["tokens"]["access"]
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    assert api.get("/api/auth/me").json()["name"] == "Ann"


def test_duplicate_email_and_weak_password(api, user):
    r = api.post("/api/auth/signup", {"email": "a@example.com", "password": "s3cure-pass!"}, format="json")
    assert r.status_code == 400
    assert "email" in r.json()["error"]["fields"]
    r = api.post("/api/auth/signup", {"email": "z@example.com", "password": "123"}, format="json")
    assert "password" in r.json()["error"]["fields"]


def test_wrong_password_generic_message(api, user):
    r = api.post("/api/auth/login", {"email": "a@example.com", "password": "nope-nope"}, format="json")
    assert r.status_code == 400
    assert "incorrect" in str(r.json())


def test_requires_auth(api):
    assert api.get("/api/auth/me").status_code == 401


def test_refresh(api, user):
    from apps.accounts.serializers import tokens_for

    r = api.post("/api/auth/refresh", {"refresh": tokens_for(user)["refresh"]}, format="json")
    assert r.status_code == 200 and r.json()["access"]


def test_delete_account(client_a, user):
    from apps.accounts.models import User

    assert client_a.delete("/api/auth/me").status_code == 204
    assert not User.objects.filter(pk=user.pk).exists()
