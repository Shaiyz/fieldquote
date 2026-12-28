"""Payment webhooks. Stripe: signature checked (Stripe-Signature). Tap: the charge is fetched back from Tap before
anything is marked paid. Each event is applied once."""
import json
import logging

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import text

from app import config, db
from app.services import payments

router = APIRouter(tags=["webhooks"])
log = logging.getLogger("webhooks")


def _first(provider: str, event_id: str, etype: str) -> bool:
    with db.engine.begin() as c:
        return bool(c.execute(text("INSERT INTO webhook_events (provider, event_id, event_type) VALUES (:p, :i, :t) ON CONFLICT DO NOTHING RETURNING 1"),
                              {"p": provider, "i": event_id, "t": etype}).first())


@router.post("/webhooks/stripe")
async def stripe_webhook(request: Request):
    raw = await request.body()
    if not payments.stripe_signature_ok(raw, request.headers.get("Stripe-Signature"), config.env("STRIPE_WEBHOOK_SECRET")):
        raise HTTPException(status_code=401, detail="bad_signature")
    ev = json.loads(raw)
    if not _first("stripe", ev.get("id", ""), ev.get("type", "")):
        return {"outcome": "duplicate"}
    obj = (ev.get("data") or {}).get("object") or {}
    if ev.get("type") in ("checkout.session.completed", "checkout.session.async_payment_succeeded") and obj.get("payment_status") == "paid":
        pid = (obj.get("metadata") or {}).get("payment_id")
        p = db.row("SELECT p.id, b.stripe_account_id FROM payments p JOIN businesses b ON b.id = p.business_id WHERE p.id = CAST(:i AS uuid)", i=pid) if pid else None
        if not p or (ev.get("account") and ev["account"] != p["stripe_account_id"]):
            return {"outcome": "no_payment"}
        return {"outcome": "paid" if payments.mark_paid(str(p["id"]), obj.get("payment_intent")) else "already_paid"}
    if ev.get("type") == "account.updated":
        db.execute("UPDATE businesses SET stripe_charges_enabled = :e WHERE stripe_account_id = :a", e=bool(obj.get("charges_enabled")), a=obj.get("id"))
        return {"outcome": "account"}
    return {"outcome": "ignored"}


@router.post("/webhooks/tap")
async def tap_webhook(request: Request):
    raw = await request.body()
    try:
        charge_id = json.loads(raw).get("id", "")
    except ValueError:
        raise HTTPException(status_code=400, detail="bad_body") from None
    if not charge_id.startswith("chg_"):
        return {"outcome": "ignored"}
    status, pid = payments.tap_charge_status(charge_id)      # trust Tap's API, not the posted body
    if status != "CAPTURED" or not pid:
        return {"outcome": status.lower() or "unknown"}
    if not _first("tap", charge_id, "charge.captured"):
        return {"outcome": "duplicate"}
    return {"outcome": "paid" if payments.mark_paid(pid, charge_id) else "already_paid"}
