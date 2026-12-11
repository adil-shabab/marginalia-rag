from rest_framework import serializers

from apps.documents.models import Document

from .models import Conversation, Message


class MessageSerializer(serializers.ModelSerializer):
    citations = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ["id", "role", "content", "status", "citations", "created_at"]

    def get_citations(self, m):
        current = self.context.get("current_versions", {})
        out = []
        for c in m.citations:
            c = dict(c)
            cur = current.get(c.get("document_id"))
            # The answer was based on an older version than the one now in use.
            c["outdated"] = cur is not None and cur != c.get("version_no")
            out.append(c)
        return out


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
    messages = serializers.SerializerMethodField()

    def get_messages(self, conv):
        from apps.documents.models import DocumentVersion

        current = dict(
            DocumentVersion.objects.filter(owner=conv.owner, is_current=True).values_list("document_id", "version_no")
        )
        current = {str(k): v for k, v in current.items()}
        return MessageSerializer(conv.messages.all(), many=True, context={"current_versions": current}).data

    class Meta(ConversationSerializer.Meta):
        fields = ConversationSerializer.Meta.fields + ["messages"]


class AskSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=2000, trim_whitespace=True)
    stream = serializers.BooleanField(default=True)
