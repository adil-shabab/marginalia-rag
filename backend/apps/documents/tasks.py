import logging

from celery import shared_task
from django.db import IntegrityError, transaction
from django.utils import timezone

from . import storage
from .chunking import chunk_blocks
from .embeddings import embed_passages
from .models import Chunk, DocumentVersion
from .parsing import ParseError, parse
from .safety import find_injection

log = logging.getLogger(__name__)
BATCH = 64


@shared_task(bind=True, max_retries=2, default_retry_delay=10)
def ingest_version(self, version_id):
    """Parse → chunk → embed → store → promote. Safe to re-run (idempotent)."""
    try:
        v = DocumentVersion.objects.select_related("document").get(pk=version_id)
    except DocumentVersion.DoesNotExist:
        return "gone"  # deleted before we got to it
    if v.status == DocumentVersion.Status.READY:
        return "already-ready"
    DocumentVersion.objects.filter(pk=v.pk).update(status=DocumentVersion.Status.PROCESSING, error="")
    try:
        blocks, pages = parse(storage.absolute(v.file_path))
        chunks = chunk_blocks(blocks)
        if not chunks:
            raise ParseError("No readable text found in this file.")
        title = v.document.title
        rows, warnings = [], []
        flagged = {}
        for c in chunks:
            hit = find_injection(c.text)
            if hit:
                flagged[c.index] = True
                if len(warnings) < 5:
                    warnings.append({"type": "instructions", "page": c.page_start, "excerpt": hit})
        for i in range(0, len(chunks), BATCH):
            batch = chunks[i:i + BATCH]
            # Title prefix gives each passage document context ("Leave policy: | Annual | 24 |").
            vecs = embed_passages([f"{title}\n{c.text}" for c in batch])
            rows += [
                Chunk(version=v, document_id=v.document_id, owner_id=v.owner_id, index=c.index, kind=c.kind,
                      text=c.text, page_start=c.page_start, page_end=c.page_end, embedding=vec,
                      suspicious=flagged.get(c.index, False))
                for c, vec in zip(batch, vecs)
            ]
        with transaction.atomic():
            Chunk.objects.filter(version=v).delete()  # idempotent on redelivery
            Chunk.objects.bulk_create(rows, batch_size=500)
            DocumentVersion.objects.filter(pk=v.pk).update(
                status=DocumentVersion.Status.READY, page_count=pages, chunk_count=len(rows), warnings=warnings,
                processed_at=timezone.now(),
            )
        from .services import promote_version

        promote_version(v.pk)
        log.info("ingested version=%s chunks=%d", v.pk, len(rows))
        _after_ready(v.pk)
        return "ready"
    except ParseError as e:
        _fail(v.pk, str(e))
        return "failed"
    except (IntegrityError, FileNotFoundError):
        if not DocumentVersion.objects.filter(pk=version_id).exists():
            return "gone"  # document deleted mid-ingest; cascade already removed rows
        _fail(version_id, "The uploaded file is missing. Please upload it again.")
        return "failed"  # document deleted mid-ingest; cascade already removed rows
    except Exception as e:  # unexpected – retry, then fail with a generic message
        log.exception("ingest failed version=%s", version_id)
        if self.request.retries < self.max_retries and not self.request.is_eager:
            raise self.retry(exc=e)
        _fail(v.pk, "Something went wrong while reading this file. Please try uploading it again.")
        return "failed"


def _fail(version_id, message):
    DocumentVersion.objects.filter(pk=version_id).update(
        status=DocumentVersion.Status.FAILED, error=message, processed_at=timezone.now()
    )


def _after_ready(version_id):
    from django.db import transaction as tx

    tx.on_commit(lambda: _safe_delay(summarize_version, version_id))


def _safe_delay(task, *args):
    try:
        task.delay(str(args[0]))
    except Exception:
        log.exception("could not enqueue %s", task.name)


@shared_task(bind=True, max_retries=1, default_retry_delay=20)
def summarize_version(self, version_id):
    """Short summary + suggested questions so users know what's inside documents others wrote."""
    from .summaries import summarize

    try:
        v = DocumentVersion.objects.select_related("document").get(pk=version_id)
    except DocumentVersion.DoesNotExist:
        return "gone"
    chunks = list(Chunk.objects.filter(version=v).order_by("index").values_list("text", flat=True))
    if not chunks:
        return "empty"
    try:
        summary, questions = summarize(v.document.title, chunks)
    except Exception as e:
        log.exception("summary failed version=%s", version_id)
        if self.request.retries < self.max_retries and not self.request.is_eager:
            raise self.retry(exc=e)
        from .summaries import extractive_summary

        summary, questions = extractive_summary(v.document.title, chunks)
    questions = answerable(v, questions)
    DocumentVersion.objects.filter(pk=version_id).update(summary=summary, suggested_questions=questions)
    return "ok"


def answerable(version, questions):
    """Only suggest questions this app will actually answer: each must clear the same relevance gate
    a real question has to clear. A suggestion that ends in 'Not in your documents' is worse than none."""
    from apps.chat import retrieval

    keep = []
    for q in questions:
        hits = retrieval.search(version.owner, q, document_ids=[version.document_id], k=3)
        if retrieval.relevant(hits):
            keep.append(q)
    return keep
