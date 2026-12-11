import json

from django.http import StreamingHttpResponse
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from apps.core.idempotency import idempotent
from apps.core.throttles import AskThrottle

from . import answering
from .models import Conversation
from .serializers import AskSerializer, ConversationDetailSerializer, ConversationSerializer


def sse(events):
    for event, data in events:
        yield f"event: {event}\ndata: {json.dumps(data)}\n\n"


class ConversationViewSet(ModelViewSet):
    http_method_names = ["get", "post", "patch", "delete"]

    def get_queryset(self):
        return Conversation.objects.filter(owner=self.request.user)

    def get_serializer_class(self):
        return ConversationDetailSerializer if self.action == "retrieve" else ConversationSerializer

    def get_throttles(self):
        if self.action == "ask":
            return [*super().get_throttles(), AskThrottle()]
        return super().get_throttles()

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    @action(detail=True, methods=["post"])
    @idempotent
    def ask(self, request, pk=None):
        conv = self.get_object()
        s = AskSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        events = answering.answer(conv, s.validated_data["question"])
        if not s.validated_data["stream"]:
            final = [d for e, d in events if e == "done"][-1]
            return Response(final["message"])
        resp = StreamingHttpResponse(sse(events), content_type="text/event-stream")
        resp["Cache-Control"] = "no-cache"
        resp["X-Accel-Buffering"] = "no"  # tell nginx not to buffer the stream
        return resp
