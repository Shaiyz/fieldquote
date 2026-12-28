"""Files on local disk under STORAGE_DIR/<business>/<kind>/<random>.<ext>. Only these kinds and sizes are accepted."""
import os
import secrets
from pathlib import Path

from fastapi import HTTPException, UploadFile

from app import config

LIMITS = {"audio": 25_000_000, "photo": 12_000_000, "receipt": 12_000_000, "logo": 2_000_000}
TYPES = {
    "audio": {"audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/wav": "wav", "audio/x-wav": "wav",
              "audio/webm": "webm", "audio/ogg": "ogg", "video/webm": "webm"},
    "photo": {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic"},
}
TYPES["receipt"] = {**TYPES["photo"], "application/pdf": "pdf"}
TYPES["logo"] = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}


async def save(business_id, kind: str, up: UploadFile) -> tuple[str, str]:
    mime = (up.content_type or "").split(";")[0].strip().lower()
    ext = TYPES[kind].get(mime)
    if not ext:
        raise HTTPException(status_code=415, detail=f"bad_file_type:{kind}")
    data = await up.read()
    if len(data) > LIMITS[kind]:
        raise HTTPException(status_code=413, detail=f"file_too_large:{kind}")
    rel = Path(str(business_id)) / kind / f"{secrets.token_hex(12)}.{ext}"
    full = Path(config.STORAGE_DIR) / rel
    full.parent.mkdir(parents=True, exist_ok=True)
    full.write_bytes(data)
    return str(rel), mime


def path(rel: str) -> str:
    full = (Path(config.STORAGE_DIR) / rel).resolve()
    if not str(full).startswith(str(Path(config.STORAGE_DIR).resolve()) + os.sep):
        raise HTTPException(status_code=404, detail="not_found")
    return str(full)
