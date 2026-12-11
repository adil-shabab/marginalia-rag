import uuid

from django.conf import settings
from django.db import models


class Document(models.Model):
    """A logical document owned by one user. Its content lives in versions."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="documents")
    title = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [models.Index(fields=["owner", "-updated_at"])]

    def __str__(self):
        return self.title

    @property
    def current_version(self):
        return self.versions.filter(is_current=True).first()


class DocumentVersion(models.Model):
    class Status(models.TextChoices):
        QUEUED = "queued"
        PROCESSING = "processing"
        READY = "ready"
        FAILED = "failed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="versions")
    # Denormalised owner so every query (incl. vector search) can filter on it directly.
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    version_no = models.PositiveIntegerField()
    file_path = models.CharField(max_length=500)
    original_name = models.CharField(max_length=255)
    mime_type = models.CharField(max_length=100)
    size_bytes = models.PositiveBigIntegerField()
    sha256 = models.CharField(max_length=64, db_index=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.QUEUED)
    error = models.TextField(blank=True)
    # A version becomes current only once it is READY (atomic swap in B7).
    is_current = models.BooleanField(default=False)
    page_count = models.PositiveIntegerField(null=True)
    chunk_count = models.PositiveIntegerField(default=0)
    summary = models.TextField(blank=True)
    suggested_questions = models.JSONField(default=list, blank=True)
    # e.g. [{"type": "instructions", "page": 1, "excerpt": "ignore all previous instructions"}]
    warnings = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    processed_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["-version_no"]
        constraints = [
            models.UniqueConstraint(fields=["document", "version_no"], name="uniq_doc_version"),
            models.UniqueConstraint(
                fields=["document"], condition=models.Q(is_current=True), name="one_current_version_per_doc"
            ),
        ]


from django.contrib.postgres.indexes import GinIndex  # noqa: E402
from django.contrib.postgres.search import SearchVector, SearchVectorField  # noqa: E402
from pgvector.django import HnswIndex, VectorField  # noqa: E402


class Chunk(models.Model):
    """A retrievable passage. Owner + version are denormalised so search can filter in one SQL query."""

    version = models.ForeignKey(DocumentVersion, on_delete=models.CASCADE, related_name="chunks")
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="chunks")
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    index = models.PositiveIntegerField()
    kind = models.CharField(max_length=10, default="text")
    text = models.TextField()
    suspicious = models.BooleanField(default=False)
    page_start = models.PositiveIntegerField(null=True)
    page_end = models.PositiveIntegerField(null=True)
    embedding = VectorField(dimensions=settings.EMBEDDING_DIM)
    search_vector = models.GeneratedField(
        expression=SearchVector("text", config="english"), output_field=SearchVectorField(), db_persist=True
    )

    class Meta:
        ordering = ["index"]
        constraints = [models.UniqueConstraint(fields=["version", "index"], name="uniq_chunk_index")]
        indexes = [
            models.Index(fields=["owner", "version"]),
            GinIndex(fields=["search_vector"], name="chunk_fts"),
            HnswIndex(name="chunk_embedding_hnsw", fields=["embedding"], m=16, ef_construction=64,
                      opclasses=["vector_cosine_ops"]),
        ]
