from pathlib import Path

from django.conf import settings
from rest_framework.exceptions import ValidationError

ALLOWED = {
    ".pdf": ("application/pdf", b"%PDF"),
    ".docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", b"PK"),
    ".txt": ("text/plain", None),
    ".md": ("text/markdown", None),
}


def validate_upload(uploaded):
    """Check extension, size and magic bytes. Returns (ext, mime)."""
    if uploaded is None:
        raise ValidationError({"file": ["Choose a file to upload."]})
    ext = Path(uploaded.name or "").suffix.lower()
    if ext not in ALLOWED:
        raise ValidationError({"file": ["Unsupported file type. Use PDF, DOCX, TXT or MD."]})
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if uploaded.size == 0:
        raise ValidationError({"file": ["This file is empty."]})
    if uploaded.size > max_bytes:
        raise ValidationError({"file": [f"File is larger than {settings.MAX_UPLOAD_MB} MB."]})
    mime, magic = ALLOWED[ext]
    head = uploaded.read(8)
    uploaded.seek(0)
    if magic and not head.startswith(magic):
        raise ValidationError({"file": [f"This doesn't look like a real {ext[1:].upper()} file."]})
    if not magic and b"\x00" in head:
        raise ValidationError({"file": ["This doesn't look like a text file."]})
    return ext, mime
