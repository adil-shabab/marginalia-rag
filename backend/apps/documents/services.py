import re
import logging
from pathlib import Path

from django.db import transaction
from django.db.models import Max

from . import storage
from .models import Chunk, Document, DocumentVersion
from .validation import validate_upload


log = logging.getLogger(__name__)


def enqueue_ingest(version_id):
    """Queue ingestion after commit. If the broker is down the upload still succeeds;
    the version stays 'queued' and can be retried via the reprocess endpoint."""
    from .tasks import ingest_version

    def _send():
        try:
            ingest_version.delay(str(version_id))
        except Exception:
            log.exception("could not enqueue ingest for version=%s", version_id)

    transaction.on_commit(_send)


def reprocess(version):
    DocumentVersion.objects.filter(pk=version.pk).update(status=DocumentVersion.Status.QUEUED, error="")
    enqueue_ingest(version.pk)


def clean_title(filename: str) -> str:
    """'ViralLens_Take-Home__Chat.pdf' -> 'ViralLens Take-Home Chat'; 'acme-handbook-v1.pdf' -> 'Acme handbook v1'."""
    stem = Path(filename).stem.replace("_", " ")
    # "01-lease-agreement" – a sort prefix, not part of the name. Years like "2024 report" are kept.
    stem = re.sub(r"^\d{1,2}[\s.-]+(?=[A-Za-z])", "", stem)
    if " " not in stem.strip():
        stem = stem.replace("-", " ").replace(".", " ")
    stem = re.sub(r"\s+", " ", stem).strip() or "Untitled document"
    return stem[0].upper() + stem[1:]


def unique_title(user, title: str) -> str:
    """Two documents with the same name are impossible to tell apart in a list – number the newcomer."""
    taken = set(Document.objects.filter(owner=user, title__startswith=title).values_list("title", flat=True))
    if title not in taken:
        return title
    n = 2
    while f"{title} ({n})" in taken:
        n += 1
    return f"{title} ({n})"


@transaction.atomic
def create_document(user, uploaded, title=None):
    ext, mime = validate_upload(uploaded)
    rel, sha, size = storage.save_upload(user.id, uploaded, ext)
    doc = Document.objects.create(owner=user, title=unique_title(user, (title or clean_title(uploaded.name))[:240]))
    v = DocumentVersion.objects.create(
        document=doc, owner=user, version_no=1, file_path=rel, original_name=uploaded.name[:255],
        mime_type=mime, size_bytes=size, sha256=sha,
    )
    enqueue_ingest(v.id)
    return doc


class IdenticalVersion(Exception):
    pass


def _sha(uploaded):
    import hashlib

    h = hashlib.sha256()
    for c in uploaded.chunks():
        h.update(c)
    uploaded.seek(0)
    return h.hexdigest()


def find_duplicate(user, doc):
    v = doc.versions.first()
    other = (DocumentVersion.objects.filter(owner=user, sha256=v.sha256).exclude(document=doc)
             .select_related("document").first())
    return other.document if other else None


@transaction.atomic
def add_version(doc, uploaded):
    ext, mime = validate_upload(uploaded)
    latest = doc.versions.first()
    if latest and latest.status != DocumentVersion.Status.FAILED and latest.sha256 == _sha(uploaded):
        raise IdenticalVersion()
    # Lock the document row so two concurrent uploads can't get the same version number.
    Document.objects.select_for_update().get(pk=doc.pk)
    rel, sha, size = storage.save_upload(doc.owner_id, uploaded, ext)
    n = (doc.versions.aggregate(m=Max("version_no"))["m"] or 0) + 1
    v = DocumentVersion.objects.create(
        document=doc, owner_id=doc.owner_id, version_no=n, file_path=rel, original_name=uploaded.name[:255],
        mime_type=mime, size_bytes=size, sha256=sha,
    )
    doc.save(update_fields=["updated_at"])
    enqueue_ingest(v.id)
    return v


def promote_version(version_id):
    """Make a READY version current – but only if it is newer than the current one.

    Runs in one transaction with the document row locked, so retrieval never sees two
    current versions (also guaranteed by a partial unique constraint).
    """
    with transaction.atomic():
        v = DocumentVersion.objects.select_related("document").get(pk=version_id)
        Document.objects.select_for_update().get(pk=v.document_id)
        cur = DocumentVersion.objects.filter(document_id=v.document_id, is_current=True).first()
        if cur and cur.pk == v.pk:
            return True  # re-ingest of the current version (e.g. task redelivery)
        if cur and cur.version_no > v.version_no:
            # A newer version finished first; this one is already outdated – drop its chunks.
            Chunk.objects.filter(version=v).delete()
            return False
        if cur:
            DocumentVersion.objects.filter(pk=cur.pk).update(is_current=False)
            # Old text is removed from the index, so it can never be used for an answer again.
            Chunk.objects.filter(version=cur).delete()
        DocumentVersion.objects.filter(pk=v.pk).update(is_current=True)
        return True


REMOVED_ANSWER = "This answer was removed because a document it used was deleted."


def redact_messages(document_ids):
    """Answers derived from deleted documents are removed too – not just the file."""
    from apps.chat.models import Message

    ids = {str(i) for i in document_ids}
    msgs = Message.objects.filter(role="assistant").exclude(citations=[])
    # Narrow with a JSON containment query per document id, then double-check in Python.
    from django.db.models import Q

    q = Q()
    for i in ids:
        q |= Q(citations__contains=[{"document_id": i}])
    for m in msgs.filter(q):
        if any(c.get("document_id") in ids for c in m.citations):
            m.content = REMOVED_ANSWER
            m.citations = []
            m.status = "redacted"
            m.save(update_fields=["content", "citations", "status"])


def delete_document(doc):
    """Hard delete: versions, chunks, stored files and answers that quoted it."""
    paths = list(doc.versions.values_list("file_path", flat=True))
    with transaction.atomic():
        redact_messages([doc.pk])
        doc.delete()
    for p in paths:
        storage.delete_file(p)


def delete_version(version):
    """Delete one non-current version (file + any chunks)."""
    if version.is_current:
        raise ValueError("current")
    path = version.file_path
    version.delete()
    storage.delete_file(path)


def delete_all_user_data(user):
    for doc in Document.objects.filter(owner=user):
        delete_document(doc)
    storage.delete_user_dir(user.id)
