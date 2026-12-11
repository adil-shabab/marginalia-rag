"""Hybrid retrieval: vector similarity + Postgres full-text, fused with Reciprocal Rank Fusion.

Every query is filtered by owner AND current version in the same SQL statement – there is no
code path that can return another user's text or an outdated version.
"""
import re
from dataclasses import dataclass

from django.conf import settings
from django.contrib.postgres.search import SearchQuery, SearchRank
from pgvector.django import CosineDistance

from apps.documents.embeddings import embed_query
from apps.documents.models import Chunk

CANDIDATES = 24
RRF_K = 60
# A passage containing *every* key word of the question may clear a slightly lower similarity bar.
# Short questions ("Are pets allowed?") embed weakly; the words being there is strong evidence.
# Measured in docs/calibration.md: off-topic questions never contain all their key words.
ALL_TERMS_BONUS = 0.08
_STOP = set("""a an and are as at be been but by can could did do does for from had has have how i if in into is it its
me my no not of on or our shall should so than that the their them then there these they this to was we were what when
where which who whom why will with would you your about tell give much many any""".split())
_WORD = re.compile(r"[A-Za-z0-9][A-Za-z0-9'\-]{1,}")


@dataclass
class Hit:
    chunk: Chunk
    similarity: float
    keyword: bool
    score: float
    all_terms: bool = False


def _base(user, document_ids=None):
    qs = Chunk.objects.filter(owner=user, version__is_current=True, version__status="ready")
    if document_ids:
        qs = qs.filter(document_id__in=document_ids)
    return qs.select_related("document", "version")


def _keyword_query(text):
    terms = [t for t in _WORD.findall(text) if len(t) > 2]
    if not terms:
        return None
    q = None
    for t in terms[:16]:
        part = SearchQuery(t, config="english")
        q = part if q is None else q | part
    return q


def _key_terms(text):
    return [t for t in _WORD.findall(text) if t.lower() not in _STOP and (len(t) > 2 or any(ch.isdigit() for ch in t))][:8]


def _all_terms_query(text):
    terms = _key_terms(text)
    if not terms:
        return None
    q = None
    for t in terms:
        part = SearchQuery(t, config="english")
        q = part if q is None else q & part
    return q


def search(user, question, document_ids=None, k=None):
    k = k or settings.RETRIEVAL_TOP_K
    base = _base(user, document_ids)
    qvec = embed_query(question)
    vec = list(base.annotate(dist=CosineDistance("embedding", qvec)).order_by("dist")[:CANDIDATES])
    kw = []
    sq = _keyword_query(question)
    if sq is not None:
        kw = list(
            base.filter(search_vector=sq).annotate(rank=SearchRank("search_vector", sq)).order_by("-rank")[:CANDIDATES]
        )
    sims = {c.pk: 1 - c.dist for c in vec}
    fused, chunks = {}, {}
    for rank, c in enumerate(vec):
        fused[c.pk] = fused.get(c.pk, 0) + 1 / (RRF_K + rank)
        chunks[c.pk] = c
    kw_ids = set()
    for rank, c in enumerate(kw):
        fused[c.pk] = fused.get(c.pk, 0) + 1 / (RRF_K + rank)
        chunks.setdefault(c.pk, c)
        kw_ids.add(c.pk)
    ordered = sorted(fused, key=fused.get, reverse=True)[:k]
    if ordered and any(pk not in sims for pk in ordered):
        # keyword-only hits: compute their similarity too so the relevance gate is consistent
        for c in base.filter(pk__in=[pk for pk in ordered if pk not in sims]).annotate(
            dist=CosineDistance("embedding", qvec)
        ):
            sims[c.pk] = 1 - c.dist
    every = set()
    aq = _all_terms_query(question)
    if aq is not None and ordered:
        every = set(base.filter(pk__in=ordered, search_vector=aq).values_list("pk", flat=True))
    return [Hit(chunks[pk], sims.get(pk, 0.0), pk in kw_ids, fused[pk], pk in every) for pk in ordered]


def effective(h):
    return h.similarity + (ALL_TERMS_BONUS if h.all_terms else 0.0)


def relevant(hits):
    """Relevance gate. A wrong answer is worse than no answer: if nothing is close enough, refuse."""
    if not hits:
        return []
    best = max(effective(h) for h in hits)
    if best < settings.RETRIEVAL_MIN_SCORE:
        return []
    # Drop the long tail that is much weaker than the best match.
    floor = max(settings.RETRIEVAL_MIN_SCORE - 0.05, best - 0.15)
    return [h for h in hits if effective(h) >= floor or (h.keyword and h.similarity >= floor - 0.05)]
