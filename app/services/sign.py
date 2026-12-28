"""E-signatures: what the client saw is frozen as a snapshot, hashed (sha256) and stored with name, drawn signature,
IP, browser and time. The same snapshot is what the job and invoice are built from."""
import hashlib
import json

from fastapi import HTTPException
from sqlalchemy import text

MAX_SIGNATURE = 300_000   # data URL size


def digest(snapshot: dict) -> str:
    return hashlib.sha256(json.dumps(snapshot, sort_keys=True, separators=(",", ":"), default=str).encode()).hexdigest()


def record(c, business_id, doc_kind: str, doc_id, snapshot: dict, signer_name: str, signer_email: str | None, image: str | None,
           ip: str | None, ua: str | None):
    name = (signer_name or "").strip()
    if len(name) < 2:
        raise HTTPException(status_code=422, detail="signer_name_required")
    if image and (not image.startswith("data:image/png;base64,") or len(image) > MAX_SIGNATURE):
        raise HTTPException(status_code=422, detail="bad_signature")
    h = digest(snapshot)
    sid = c.execute(text("""INSERT INTO signatures (business_id, doc_kind, doc_id, signer_name, signer_email, image_png, ip, user_agent,
                                document_hash, snapshot)
                            VALUES (:b, :k, :d, :n, :e, :img, :ip, :ua, :h, CAST(:s AS jsonb)) RETURNING id"""),
                    {"b": business_id, "k": doc_kind, "d": doc_id, "n": name[:160], "e": (signer_email or "").strip().lower() or None,
                     "img": image, "ip": ip, "ua": (ua or "")[:300], "h": h, "s": json.dumps(snapshot, default=str)}).scalar_one()
    return sid, h
