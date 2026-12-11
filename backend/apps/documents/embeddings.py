"""Embeddings run locally (fastembed / ONNX) – document text is never sent to a third party for indexing.

`hash` is a deterministic bag-of-words embedder used in tests (fast, no model download).
"""
import hashlib
import math
import re
import threading

from django.conf import settings

_model = None
_lock = threading.Lock()
_WORD = re.compile(r"[a-z0-9]+")


def _fastembed():
    global _model
    with _lock:
        if _model is None:
            from fastembed import TextEmbedding

            _model = TextEmbedding(settings.EMBEDDING_MODEL)
    return _model


def _hash_embed(text):
    dim = settings.EMBEDDING_DIM
    v = [0.0] * dim
    for w in _WORD.findall(text.lower()):
        h = int(hashlib.md5(w.encode()).hexdigest(), 16)
        v[h % dim] += 1.0 if (h >> 8) & 1 else -1.0
    n = math.sqrt(sum(x * x for x in v)) or 1.0
    return [x / n for x in v]


def embed_passages(texts):
    if settings.EMBEDDING_PROVIDER == "hash":
        return [_hash_embed(t) for t in texts]
    return [e.tolist() for e in _fastembed().passage_embed(texts, batch_size=32)]


def embed_query(text):
    if settings.EMBEDDING_PROVIDER == "hash":
        return _hash_embed(text)
    return next(iter(_fastembed().query_embed(text))).tolist()
