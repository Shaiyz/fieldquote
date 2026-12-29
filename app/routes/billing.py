"""The contractor's own subscription (Solo / Team / Business), billed by Paddle as merchant of record (USD).

Plans: Solo $79/mo (1 user), Team $139/mo (5 users), Business $199/mo (15 users); yearly = 10 months.
Price ids come from .env (PADDLE_PRICE_<PLAN>_<MONTHLY|YEARLY>), created by scripts/paddle_setup.py.
After the trial, without an active plan, sending quotes and invoices stops; everything else keeps working.
"""
import hashlib
import hmac
import json
import logging
import time
from datetime import datetime, timezone
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import text

from app import config, db
from app.deps import owner
from app.services import referrals
from app.util import iso

router = APIRouter(tags=["billing"])
log = logging.getLogger("billing")
PLANS = {
    "solo": {"name": "Solo", "monthly": 79, "yearly": 790, "seats": 1},
    "team": {"name": "Team", "monthly": 139, "yearly": 1390, "seats": 5},
    "business": {"name": "Business", "monthly": 199, "yearly": 1990, "seats": 15},
}
BASES = {"sandbox": "https://sandbox-api.paddle.com", "production": "https://api.paddle.com"}
RUNNING = ("active", "trialing", "past_due")


def subscription_state(b: dict) -> dict:
    now = datetime.now(timezone.utc)
    trial_over = b["plan_status"] == "trialing" and b["trial_ends_at"] is not None and b["trial_ends_at"] < now
    locked = b["plan_status"] == "canceled" or trial_over or (b["plan_status"] == "past_due" and b["current_period_end"] and b["current_period_end"] < now)
    return {"plan": b["plan"], "status": b["plan_status"], "trialEndsAt": iso(b["trial_ends_at"]), "currentPeriodEnd": iso(b["current_period_end"]),
            "locked": bool(locked), "managedByPaddle": bool(b["paddle_subscription_id"])}


def require_active(business_id) -> None:
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=business_id)
    if subscription_state(b)["locked"]:
        raise HTTPException(status_code=402, detail="subscription_required")


def _env() -> str:
    e = config.env("PADDLE_ENV").lower()
    if e not in BASES:
        raise HTTPException(status_code=503, detail="billing_not_configured")
    key = config.env("PADDLE_API_KEY")
    if key and (("_sdbx_" in key) != (e == "sandbox")):
        raise HTTPException(status_code=503, detail="billing_key_mismatch")
    return e


def paddle(method: str, path: str, body: dict | None = None, params: dict | None = None) -> dict:
    r = httpx.request(method, BASES[_env()] + path, json=body, params=params, timeout=20,
                      headers={"Authorization": f"Bearer {config.env('PADDLE_API_KEY')}"})
    data = r.json() if r.content else {}
    if r.status_code >= 400:
        log.warning("Paddle %s %s -> %s", method, path, r.status_code)
        raise HTTPException(status_code=502, detail="billing_provider_error")
    return data


def price_id(plan: str, cycle: str) -> str | None:
    return config.env(f"PADDLE_PRICE_{plan.upper()}_{cycle.upper()}") or None


def plan_for_price(pid: str | None) -> tuple[str, str] | None:
    for plan in PLANS:
        for cycle in ("monthly", "yearly"):
            if pid and price_id(plan, cycle) == pid:
                return plan, cycle
    return None


@router.get("/api/v1/billing")
def billing(user: dict = Depends(owner)):
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"])
    on = bool(config.env("PADDLE_API_KEY") and config.env("PADDLE_CLIENT_TOKEN"))
    env = config.env("PADDLE_ENV").lower()
    return {"subscription": subscription_state(b), "plans": [{"code": k, **v} for k, v in PLANS.items()],
            "paddle": {"enabled": on and env in BASES, "environment": env, "clientToken": config.env("PADDLE_CLIENT_TOKEN") if on else None}}


class CheckoutIn(BaseModel):
    plan: Literal["solo", "team", "business"]
    cycle: Literal["monthly", "yearly"] = "monthly"


@router.post("/api/v1/billing/checkout")
def checkout(body: CheckoutIn, user: dict = Depends(owner)):
    pid = price_id(body.plan, body.cycle)
    if not pid:
        raise HTTPException(status_code=503, detail="billing_not_configured")
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"])
    seats = db.row("SELECT count(*) AS n FROM users WHERE business_id = :b", b=b["id"])["n"]
    if seats > PLANS[body.plan]["seats"]:
        raise HTTPException(status_code=409, detail="too_many_users_for_plan")
    if b["paddle_subscription_id"] and b["paddle_status"] in RUNNING:
        paddle("PATCH", f"/subscriptions/{b['paddle_subscription_id']}", {"items": [{"price_id": pid, "quantity": 1}],
                                                                         "proration_billing_mode": "prorated_immediately"})
        return {"changed": True}
    cid = b["paddle_customer_id"]
    if not cid:
        found = paddle("GET", "/customers", params={"email": user["email"]}).get("data") or []
        cid = found[0]["id"] if found else paddle("POST", "/customers", {"email": user["email"], "name": b["name"]})["data"]["id"]
        db.execute("UPDATE businesses SET paddle_customer_id = :c WHERE id = :b", c=cid, b=b["id"])
    tx = paddle("POST", "/transactions", {"items": [{"price_id": pid, "quantity": 1}], "customer_id": cid,
                                          "custom_data": {"business_id": str(b["id"])}})
    return {"transactionId": tx["data"]["id"]}


@router.post("/api/v1/billing/portal")
def portal(user: dict = Depends(owner)):
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"])
    if not b["paddle_customer_id"]:
        raise HTTPException(status_code=404, detail="no_billing_customer")
    body = {"subscription_ids": [b["paddle_subscription_id"]]} if b["paddle_subscription_id"] else {}
    return {"url": paddle("POST", f"/customers/{b['paddle_customer_id']}/portal-sessions", body)["data"]["urls"]["general"]["overview"]}


def paddle_signature_ok(raw: bytes, header: str | None, secret: str | None, now: float | None = None) -> bool:
    if not secret or not header:
        return False
    parts = [p.split("=", 1) for p in header.split(";") if "=" in p]
    ts = next((v for k, v in parts if k == "ts"), "")
    sigs = [v for k, v in parts if k == "h1"]
    if not ts.isdigit() or not sigs or abs((now or time.time()) - int(ts)) > 300:
        return False
    expected = hmac.new(secret.encode(), ts.encode() + b":" + raw, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, s) for s in sigs)


@router.post("/webhooks/paddle")
async def paddle_webhook(request: Request):
    raw = await request.body()
    if not paddle_signature_ok(raw, request.headers.get("Paddle-Signature"), config.env("PADDLE_WEBHOOK_SECRET")):
        raise HTTPException(status_code=401, detail="bad_signature")
    ev = json.loads(raw)
    return {"outcome": handle_paddle(ev)}


def handle_paddle(ev: dict) -> str:
    etype, s = ev.get("event_type", ""), ev.get("data") or {}
    with db.engine.begin() as c:
        if not c.execute(text("INSERT INTO webhook_events (provider, event_id, event_type) VALUES ('paddle', :i, :t) ON CONFLICT DO NOTHING RETURNING 1"),
                         {"i": ev.get("event_id") or f"{etype}:{s.get('id')}:{ev.get('occurred_at')}", "t": etype}).first():
            return "duplicate"
        if etype == "transaction.completed":
            return referrals.record_transaction(c, s, ev.get("occurred_at"))
        if etype.startswith("adjustment."):
            return referrals.record_refund(c, s)
        if not etype.startswith("subscription."):
            return "ignored"
        bid = (s.get("custom_data") or {}).get("business_id")
        b = c.execute(text("SELECT * FROM businesses WHERE id = CAST(:b AS uuid) OR paddle_subscription_id = :s OR paddle_customer_id = :c FOR UPDATE"),
                      {"b": bid if bid else None, "s": s.get("id"), "c": s.get("customer_id")}).mappings().first()
        if not b:
            return "no_business"
        occurred = datetime.fromisoformat((ev.get("occurred_at") or datetime.now(timezone.utc).isoformat()).replace("Z", "+00:00"))
        if b["paddle_synced_at"] and occurred < b["paddle_synced_at"]:
            return "stale"
        item = (s.get("items") or [{}])[0]
        found = plan_for_price((item.get("price") or {}).get("id"))
        status = {"active": "active", "trialing": "trialing", "past_due": "past_due", "paused": "canceled", "canceled": "canceled"}.get(s.get("status"), b["plan_status"])
        period = (s.get("current_billing_period") or {}).get("ends_at")
        c.execute(text("""UPDATE businesses SET paddle_subscription_id = :sid, paddle_customer_id = coalesce(paddle_customer_id, :cid), paddle_status = :ps,
                          paddle_synced_at = :o, plan = :p, plan_status = :st, current_period_end = coalesce(CAST(:pe AS timestamptz), current_period_end),
                          trial_ends_at = CASE WHEN :st = 'trialing' THEN trial_ends_at ELSE NULL END WHERE id = :b"""),
                  {"sid": s.get("id"), "cid": s.get("customer_id"), "ps": s.get("status"), "o": occurred, "p": found[0] if found else b["plan"],
                   "st": status, "pe": period, "b": b["id"]})
        return f"subscription:{s.get('status')}"
