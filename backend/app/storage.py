"""Upload validation and file storage in GridFS."""
import io
import os
import re
from typing import Optional, Tuple
from urllib.parse import quote

from bson import ObjectId
from fastapi import HTTPException, UploadFile
from fastapi.responses import Response
from PIL import Image, ImageOps

from .config import settings
from .db import get_fs

RESUME_TYPES = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".rtf": "application/rtf",
    ".odt": "application/vnd.oasis.opendocument.text",
}


def _looks_like(ext: str, data: bytes) -> bool:
    """Checks the file's first bytes so a renamed file is not accepted."""
    if ext == ".pdf":
        return data[:5] == b"%PDF-"
    if ext in (".docx", ".odt"):
        return data[:2] == b"PK"
    if ext == ".doc":
        return data[:8] == bytes.fromhex("D0CF11E0A1B11AE1")
    if ext == ".rtf":
        return data[:5] == b"{\\rtf"
    return False


def safe_name(name: Optional[str]) -> str:
    name = os.path.basename((name or "").replace("\\", "/")).strip()
    name = re.sub(r'[\x00-\x1f"<>|:*?]', "", name)[:120].strip(". ")
    return name or "file"


def read_upload(upload: UploadFile, limit: int) -> bytes:
    data = upload.file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status_code=413, detail="file_too_large")
    if not data:
        raise HTTPException(status_code=400, detail="file_empty")
    return data


def store_resume(data: bytes, filename: Optional[str]) -> Tuple[str, str]:
    name = safe_name(filename)
    ext = os.path.splitext(name)[1].lower()
    if ext not in RESUME_TYPES or not _looks_like(ext, data):
        raise HTTPException(status_code=400, detail="resume_type")
    file_id = get_fs().put(
        data,
        filename=name,
        metadata={"kind": "resume", "content_type": RESUME_TYPES[ext]},
    )
    return str(file_id), name


def save_resume(upload: UploadFile) -> Tuple[str, str]:
    return store_resume(read_upload(upload, settings.max_resume_bytes), upload.filename)


def save_image(upload: UploadFile, kind: str = "photo", max_side: int = 900) -> str:
    """Re-encodes any uploaded picture as a JPEG of a sensible size."""
    data = read_upload(upload, settings.max_photo_bytes)
    try:
        img = Image.open(io.BytesIO(data))
        img = ImageOps.exif_transpose(img).convert("RGB")
        img.thumbnail((max_side, max_side))
        out = io.BytesIO()
        img.save(out, format="JPEG", quality=85, optimize=True)
    except Exception:
        raise HTTPException(status_code=400, detail="image_type")
    file_id = get_fs().put(
        out.getvalue(),
        filename=f"{kind}.jpg",
        metadata={"kind": kind, "content_type": "image/jpeg"},
    )
    return str(file_id)


def read_file(file_id: Optional[str]):
    """Returns (data, filename, content_type, kind) or None if it is missing."""
    if not file_id:
        return None
    try:
        grid_out = get_fs().get(ObjectId(str(file_id)))
    except Exception:
        return None
    meta = grid_out.metadata or {}
    return (
        grid_out.read(),
        grid_out.filename or "file",
        meta.get("content_type", "application/octet-stream"),
        meta.get("kind", ""),
    )


def delete_file(file_id: Optional[str]) -> None:
    if not file_id:
        return
    try:
        get_fs().delete(ObjectId(str(file_id)))
    except Exception:
        pass


def candidate_photo_response(photo_id: Optional[str]) -> Response:
    found = read_file(photo_id)
    if not found or found[3] != "photo":
        raise HTTPException(status_code=404, detail="Not found", headers={"Cache-Control": "no-store"})
    data, filename, content_type, _ = found
    response = file_response(data, filename, content_type, inline=True)
    # Publication can be withdrawn, including for a previously public photo.
    response.headers["Cache-Control"] = "private, no-store"
    return response


def file_response(
    data: bytes, filename: str, content_type: str, inline: bool = False, cache: bool = False
) -> Response:
    ascii_name = filename.encode("ascii", "ignore").decode("ascii").replace('"', "") or "file"
    disposition = "inline" if inline else "attachment"
    headers = {
        "Content-Disposition": f"{disposition}; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(filename)}",
        "X-Content-Type-Options": "nosniff",
    }
    if cache:
        headers["Cache-Control"] = "public, max-age=604800, immutable"
    return Response(content=data, media_type=content_type, headers=headers)
