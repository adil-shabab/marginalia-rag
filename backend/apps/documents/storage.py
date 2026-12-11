"""Private file storage. Files are never under a public URL; access goes through views that check ownership."""
import hashlib
import shutil
import uuid
from pathlib import Path

from django.conf import settings


def _user_dir(user_id) -> Path:
    d = Path(settings.MEDIA_ROOT) / str(user_id)
    d.mkdir(parents=True, exist_ok=True)
    return d


def save_upload(user_id, uploaded, ext: str):
    """Stream an UploadedFile to disk; return (relative_path, sha256, size)."""
    rel = f"{user_id}/{uuid.uuid4().hex}{ext}"
    path = Path(settings.MEDIA_ROOT) / rel
    _user_dir(user_id)
    h = hashlib.sha256()
    size = 0
    with open(path, "wb") as out:
        for chunk in uploaded.chunks():
            h.update(chunk)
            size += len(chunk)
            out.write(chunk)
    return rel, h.hexdigest(), size


def absolute(rel: str) -> Path:
    path = (Path(settings.MEDIA_ROOT) / rel).resolve()
    if Path(settings.MEDIA_ROOT).resolve() not in path.parents:
        raise ValueError("path escapes media root")
    return path


def delete_file(rel: str):
    try:
        absolute(rel).unlink(missing_ok=True)
    except ValueError:
        pass


def delete_user_dir(user_id):
    shutil.rmtree(Path(settings.MEDIA_ROOT) / str(user_id), ignore_errors=True)
