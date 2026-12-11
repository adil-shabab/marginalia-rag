from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from apps.core.idempotency import idempotent
from apps.core.throttles import UploadThrottle

from . import services, storage
from .models import Document
from .serializers import DocumentDetailSerializer, DocumentSerializer, VersionSerializer


class DocumentViewSet(ModelViewSet):
    parser_classes = [MultiPartParser, JSONParser]
    http_method_names = ["get", "post", "patch", "delete"]

    def get_queryset(self):
        # Ownership enforced here: other users' documents simply don't exist (404).
        return Document.objects.filter(owner=self.request.user).prefetch_related("versions")

    def get_serializer_class(self):
        return DocumentDetailSerializer if self.action == "retrieve" else DocumentSerializer

    def get_throttles(self):
        if self.action in ("create", "versions"):
            return [*super().get_throttles(), UploadThrottle()]
        return super().get_throttles()

    @idempotent
    def create(self, request, *args, **kwargs):
        doc = services.create_document(request.user, request.FILES.get("file"), request.data.get("title"))
        doc = self.get_queryset().get(pk=doc.pk)
        data = DocumentDetailSerializer(doc).data
        # Same content already uploaded as another document? Tell the user (don't block).
        dup = services.find_duplicate(request.user, doc)
        data["duplicate_of"] = {"id": str(dup.id), "title": dup.title} if dup else None
        return Response(data, status=status.HTTP_201_CREATED)

    def perform_update(self, serializer):
        old = serializer.instance.title
        doc = serializer.save()
        # Suggested questions name the document; refresh them so they use the new name.
        if doc.title != old:
            from django.db import transaction

            from .tasks import _safe_delay, summarize_version

            cur = doc.versions.filter(is_current=True).first()
            if cur:
                transaction.on_commit(lambda: _safe_delay(summarize_version, cur.pk))

    def perform_destroy(self, instance):
        services.delete_document(instance)

    @action(detail=True, methods=["post"])
    @idempotent
    def versions(self, request, pk=None):
        doc = self.get_object()
        try:
            v = services.add_version(doc, request.FILES.get("file"))
        except services.IdenticalVersion:
            return Response(
                {"error": {"code": "identical_version", "message": "This file is identical to the current version."}},
                status=409,
            )
        return Response(VersionSerializer(v).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["delete"], url_path=r"versions/(?P<version_id>[0-9a-f-]+)")
    def delete_version(self, request, pk=None, version_id=None):
        doc = self.get_object()
        v = get_object_or_404(doc.versions, pk=version_id)
        if v.is_current:
            return Response(
                {"error": {"code": "current_version", "message": "This is the version answers use. Delete the whole document instead."}},
                status=409,
            )
        services.delete_version(v)
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def reprocess(self, request, pk=None):
        """Retry a failed (or stuck) latest version."""
        doc = self.get_object()
        v = doc.versions.first()
        if v is None or v.status == "ready":
            return Response({"error": {"code": "nothing_to_do", "message": "This document is already ready."}}, status=409)
        services.reprocess(v)
        return Response(VersionSerializer(doc.versions.first()).data, status=202)

    @action(detail=True, methods=["get"])
    def file(self, request, pk=None):
        doc = self.get_object()
        vid = request.query_params.get("version")
        v = get_object_or_404(doc.versions, pk=vid) if vid else (doc.current_version or doc.versions.first())
        if v is None:
            return Response(status=404)
        resp = FileResponse(open(storage.absolute(v.file_path), "rb"), content_type=v.mime_type)
        resp["Content-Disposition"] = f'inline; filename="{v.original_name}"'
        resp["Cache-Control"] = "private, no-store"
        return resp
