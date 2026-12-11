from django.core.cache import cache
from django.db import connection
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .middleware import HOSTNAME


@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([])
def health(request):
    checks = {}
    try:
        with connection.cursor() as c:
            c.execute("SELECT 1")
        checks["db"] = "ok"
    except Exception:  # pragma: no cover
        checks["db"] = "down"
    try:
        cache.set("health", 1, 5)
        checks["redis"] = "ok"
    except Exception:  # pragma: no cover
        checks["redis"] = "down"
    ok = all(v == "ok" for v in checks.values())
    return Response({"status": "ok" if ok else "degraded", "checks": checks, "instance": HOSTNAME}, status=200 if ok else 503)
