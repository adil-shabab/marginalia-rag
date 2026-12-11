from rest_framework import serializers

from .models import Document, DocumentVersion


class VersionSerializer(serializers.ModelSerializer):
    class Meta:
        model = DocumentVersion
        fields = [
            "id", "version_no", "original_name", "mime_type", "size_bytes", "status", "error",
            "is_current", "page_count", "chunk_count", "warnings", "created_at", "processed_at",
        ]


class DocumentSerializer(serializers.ModelSerializer):
    latest = serializers.SerializerMethodField()
    current = serializers.SerializerMethodField()
    version_count = serializers.SerializerMethodField()

    class Meta:
        model = Document
        fields = ["id", "title", "created_at", "updated_at", "latest", "current", "version_count"]
        read_only_fields = ["id", "created_at", "updated_at"]

    def _versions(self, obj):
        # Uses prefetch_related("versions") – ordered newest first.
        return list(obj.versions.all())

    def get_latest(self, obj):
        v = self._versions(obj)
        return VersionSerializer(v[0]).data if v else None

    def get_current(self, obj):
        cur = next((v for v in self._versions(obj) if v.is_current), None)
        return VersionSerializer(cur).data if cur else None

    def get_version_count(self, obj):
        return len(self._versions(obj))


class DocumentDetailSerializer(DocumentSerializer):
    versions = VersionSerializer(many=True, read_only=True)
    summary = serializers.SerializerMethodField()
    suggested_questions = serializers.SerializerMethodField()

    class Meta(DocumentSerializer.Meta):
        fields = DocumentSerializer.Meta.fields + ["versions", "summary", "suggested_questions"]

    def _cur(self, obj):
        return next((v for v in self._versions(obj) if v.is_current), None)

    def get_summary(self, obj):
        cur = self._cur(obj)
        return cur.summary if cur else ""

    def get_suggested_questions(self, obj):
        cur = self._cur(obj)
        return cur.suggested_questions if cur else []
