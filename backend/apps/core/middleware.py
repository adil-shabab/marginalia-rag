import contextvars
import socket
import time
import uuid

_request_id = contextvars.ContextVar("request_id", default=None)
HOSTNAME = socket.gethostname()


def current_request_id():
    return _request_id.get()


class RequestContextMiddleware:
    """Request id + which replica served the request (shows load balancing works)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        rid = request.headers.get("X-Request-ID") or uuid.uuid4().hex
        token = _request_id.set(rid)
        start = time.monotonic()
        try:
            response = self.get_response(request)
        finally:
            _request_id.reset(token)
        response["X-Request-ID"] = rid
        response["X-Served-By"] = HOSTNAME
        response["X-Response-Time-ms"] = str(int((time.monotonic() - start) * 1000))
        response["Referrer-Policy"] = "same-origin"
        return response
