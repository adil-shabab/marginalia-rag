import pytest
from django.core.cache import cache
from rest_framework.test import APIClient


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()  # throttles / idempotency state must not leak between tests
    yield
    cache.clear()


@pytest.fixture
def api():
    return APIClient()


def make_user(email="a@example.com", password="s3cure-pass!"):
    from apps.accounts.models import User

    return User.objects.create_user(email, password)


@pytest.fixture
def user(db):
    return make_user()


@pytest.fixture
def other_user(db):
    return make_user("b@example.com")


def auth_client(user):
    from apps.accounts.serializers import tokens_for

    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens_for(user)['access']}")
    return c


@pytest.fixture
def client_a(user):
    return auth_client(user)


@pytest.fixture
def client_b(other_user):
    return auth_client(other_user)
