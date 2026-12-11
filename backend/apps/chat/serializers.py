from rest_framework import serializers

from apps.documents.models import Document

from .models import Conversation, Message


class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = ["id", "role", "content", "status", "citations", "created_at"]


class ConversationSerializer(serializers.ModelSerializer):
    document_ids = serializers.ListField(child=serializers.UUIDField(), required=False)

    class Meta:
        model = Conversation
        fields = ["id", "title", "document_ids", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_document_ids(self, ids):
        user = self.context["request"].user
        ids = list(dict.fromkeys(ids))
        owned = set(Document.objects.filter(owner=user, id__in=ids).values_list("id", flat=True))
        if len(owned) != len(ids):
            raise serializers.ValidationError("One or more documents were not found.")
        return [str(i) for i in ids]


class ConversationDetailSerializer(ConversationSerializer):
    messages = MessageSerializer(many=True, read_only=True)

    class Meta(ConversationSerializer.Meta):
        fields = ConversationSerializer.Meta.fields + ["messages"]


class AskSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=2000, trim_whitespace=True)
    stream = serializers.BooleanField(default=True)
