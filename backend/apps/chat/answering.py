"""Orchestrates one question: retrieve → gate → generate (or extract) → persist. Yields events for SSE."""
import logging

from apps.documents.models import DocumentVersion

from . import llm, retrieval
from .models import Message

log = logging.getLogger(__name__)

NOT_FOUND_TEXT = (
    "I couldn't find this in your documents. Try rephrasing, or check that the document "
    "containing the answer has been uploaded and finished processing."
)


def citation(n, hit):
    c = hit.chunk
    return {
        "n": n,
        "chunk_id": c.pk,
        "document_id": str(c.document_id),
        "document_title": c.document.title,
        "version_no": c.version.version_no,
        "page_start": c.page_start,
        "page_end": c.page_end,
        "kind": c.kind,
        "snippet": c.text[:1200],
        "score": round(hit.similarity, 3),
    }


def _history(conversation, limit=3):
    msgs = list(conversation.messages.order_by("-created_at")[: limit * 2])[::-1]
    pairs, q = [], None
    for m in msgs:
        if m.role == "user":
            q = m.content
        elif q is not None and m.status == Message.Status.ANSWERED:
            pairs.append((q, m.content))
            q = None
    return pairs


def _retrieval_query(question, history):
    # Short follow-ups ("and for sick leave?") need the previous question for context.
    if history and len(question.split()) < 8:
        return f"{history[-1][0]} {question}"
    return question


def answer(conversation, question):
    """Generator of (event, data). Persists the user + assistant messages."""
    user = conversation.owner
    history = _history(conversation)
    user_msg = Message.objects.create(conversation=conversation, role="user", content=question)
    if conversation.title == "New chat":
        conversation.title = question[:80]
    conversation.save(update_fields=["title", "updated_at"])
    yield "meta", {"user_message_id": str(user_msg.id)}

    has_docs = DocumentVersion.objects.filter(owner=user, is_current=True).exists()
    hits = retrieval.relevant(retrieval.search(user, _retrieval_query(question, history), conversation.document_ids))
    sources = [citation(i, h) for i, h in enumerate(hits, start=1)]

    status, text, cited = Message.Status.ANSWERED, "", []
    try:
        if not has_docs:
            status, text = Message.Status.NOT_FOUND, "You haven't uploaded any documents yet (or they're still processing). Upload a file and ask again."
        elif not hits:
            status, text = Message.Status.NOT_FOUND, NOT_FOUND_TEXT
        elif not llm.llm_enabled():
            status = Message.Status.EXTRACTIVE
            top = sources[:3]
            text = "\n\n".join(_passage(s) for s in top)
            cited = top
            yield "delta", {"text": text}
        else:
            yield "sources", {"sources": sources}
            buf, flushed = [], False
            for delta in llm.stream_answer(question, hits, history):
                buf.append(delta)
                if flushed:
                    yield "delta", {"text": delta}
                    continue
                head = "".join(buf).lstrip()
                # Hold output until we know it isn't a NOT_FOUND refusal, so users never see it flash.
                if len(head) >= len(llm.NOT_FOUND) and not head.startswith(llm.NOT_FOUND):
                    flushed = True
                    yield "delta", {"text": "".join(buf)}
            if not flushed and not "".join(buf).strip().startswith(llm.NOT_FOUND):
                yield "delta", {"text": "".join(buf)}
            text = "".join(buf).strip()
            if text.startswith(llm.NOT_FOUND):
                status, text = Message.Status.NOT_FOUND, NOT_FOUND_TEXT
            else:
                nums = set(llm.cited_numbers(text))
                cited = [s for s in sources if s["n"] in nums]
                if not cited:
                    # An answer with no citations is not trustworthy – refuse instead.
                    status, text = Message.Status.NOT_FOUND, NOT_FOUND_TEXT
    except llm.RefusalError:
        status, text, cited = Message.Status.ERROR, "I can't help with that request.", []
    except Exception:
        log.exception("answer generation failed")
        status, text, cited = Message.Status.ERROR, "Something went wrong while answering. Please try again.", []

    msg = Message.objects.create(conversation=conversation, role="assistant", content=text, status=status, citations=cited)
    yield "done", {"message": serialize(msg)}


def _passage(s):
    """Render a retrieved chunk as Markdown: tables stay tables, prose becomes a quote."""
    body = s["snippet"]
    where = f"**{s['document_title']}**" + (f", page {s['page_start']}" if s["page_start"] else "")
    if s["kind"] == "table":
        return f"{where} [{s['n']}]\n\n{body}"
    short = body if len(body) <= 450 else body[:450].rsplit(" ", 1)[0] + "…"
    return f"{where} [{s['n']}]\n\n> {short}"


def serialize(m):
    return {
        "id": str(m.id), "role": m.role, "content": m.content, "status": m.status,
        "citations": m.citations, "created_at": m.created_at.isoformat(),
    }
