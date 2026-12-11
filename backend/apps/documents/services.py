from pathlib import Path

from django.db import transaction
from django.db.models import Max

from . import storage
from .models import Document, DocumentVersion
from .validation import validate_upload


def enqueue_ingest(version_id):
    from .tasks import ingest_version

    transaction.on_commit(lambda: ingest_version.delay(str(version_id)))


@transaction.atomic
def create_document(user, uploaded, title=None):
    ext, mime = validate_upload(uploaded)
    rel, sha, size = storage.save_upload(user.id, uploaded, ext)
    doc = Document.objects.create(owner=user, title=(title or Path(uploaded.name).stem)[:255])
    v = DocumentVersion.objects.create(
        document=doc, owner=user, version_no=1, file_path=rel, original_name=uploaded.name[:255],
        mime_type=mime, size_bytes=size, sha256=sha,
    )
    enqueue_ingest(v.id)
    return doc


@transaction.atomic
def add_version(doc, uploaded):
    ext, mime = validate_upload(uploaded)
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


def delete_document(doc):
    """Hard delete: DB rows (versions, chunks cascade) and every stored file."""
    paths = list(doc.versions.values_list("file_path", flat=True))
    with transaction.atomic():
        doc.delete()
    for p in paths:
        storage.delete_file(p)


def delete_all_user_data(user):
    for doc in Document.objects.filter(owner=user):
        delete_document(doc)
    storage.delete_user_dir(user.id)
