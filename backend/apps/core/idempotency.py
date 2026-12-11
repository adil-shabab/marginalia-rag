"""Idempotency-Key support (Stripe-style) for unsafe POSTs: uploads, new versions, questions.

A client that retries after a network error sends the same key and gets the original result
instead of creating a duplicate document or asking (and paying for) the same question twice.
State lives in Redis, so it works across all load-balanced replicas.

  first request      → lock key (SET NX), run, store {status, body, fingerprint} for 24h
  same key, running  → 409 request_in_progress
  same key, done     → replay stored response (header Idempotent-Replayed: true)
  same key, new body → 422 idempotency_key_reused
"""
import functools
import hashlib
import json

from django.core.cache import cache
from django.http import StreamingHttpResponse
from rest_framework.response import Response

TTL = 24 * 3600
LOCK_TTL = 120
HEADER = "Idempotency-Key"


def _fingerprint(request):
    h = hashlib.sha256()
    for k in sorted(request.data.keys()) if hasattr(request.data, "keys") else []:
        v = request.data.get(k)
        if hasattr(v, "chunks"):
            for chunk in v.chunks():
                h.update(chunk)
            v.seek(0)
        else:
            h.update(f"{k}={v}".encode())
    return h.hexdigest()


def _err(status, code, message):
    return Response({"error": {"code": code, "message": message}}, status=status)


def idempotent(view_method):
    @functools.wraps(view_method)
    def wrapper(self, request, *args, **kwargs):
        key = request.headers.get(HEADER)
        if not key:
            return view_method(self, request, *args, **kwargs)
        if len(key) > 200:
            return _err(400, "invalid_idempotency_key", "Idempotency-Key is too long.")
        base = f"idem:{request.user.pk}:{request.method}:{request.path}:{key}"
        fp = _fingerprint(request)
        stored = cache.get(base)
        if stored:
            if stored["fp"] != fp:
                return _err(422, "idempotency_key_reused", "This Idempotency-Key was used with a different request.")
            resp = Response(stored["body"], status=stored["status"])
            resp["Idempotent-Replayed"] = "true"
            return resp
        if not cache.add(base + ":lock", 1, LOCK_TTL):
            return _err(409, "request_in_progress", "The same request is already being processed.")
        try:
            resp = view_method(self, request, *args, **kwargs)
        except Exception:
            cache.delete(base + ":lock")
            raise
        if isinstance(resp, StreamingHttpResponse):
            resp.streaming_content = _capture_stream(resp.streaming_content, base, fp)
            return resp
        cache.delete(base + ":lock")
        if resp.status_code < 500:
            cache.set(base, {"fp": fp, "status": resp.status_code, "body": resp.data}, TTL)
        return resp

    return wrapper


def _capture_stream(chunks, base, fp):
    """Pass SSE bytes through; when the 'done' event goes by, store the final message for replay."""
    try:
        for chunk in chunks:
            text = chunk.decode() if isinstance(chunk, bytes) else chunk
            if text.startswith("event: done"):
                data = json.loads(text.split("data: ", 1)[1])
                cache.set(base, {"fp": fp, "status": 200, "body": data["message"]}, TTL)
            yield chunk
    finally:
        cache.delete(base + ":lock")
