"""Client payments (deposits, change orders, balances), paid straight to the contractor.

- Stripe Connect (US/CA): each contractor connects an Express account; we create Checkout Sessions on it (direct charges)
  with application_fee_amount = PLATFORM_FEE_PCT. Cards, Apple Pay, Google Pay and ACH show as the account allows.
- Tap (Saudi Arabia / GCC): a charge on the contractor's Tap merchant id (mada, cards, Apple Pay).
- Test mode (dev, PAYMENTS_TEST_MODE): a fake checkout page, so the whole flow works without accounts.
- Bank transfer / cash / check: the contractor records it.
Webhooks are verified (Stripe signature) or re-fetched from the provider (Tap) before anything is marked paid.
"""
import hashlib
import hmac
import logging
import time
from decimal import Decimal

import httpx
from fastapi import HTTPException
from sqlalchemy import text

from app import config, db
from app.util import money

log = logging.getLogger("payments")
STRIPE = "https://api.stripe.com/v1"
TAP = "https://api.tap.company/v2"
ZERO_DECIMAL = {"JPY", "KRW"}
THREE_DECIMAL = {"KWD", "BHD", "OMR"}


def provider_for(b: dict) -> str | None:
    if b["payment_provider"] == "stripe" and b["stripe_account_id"] and b["stripe_charges_enabled"] and config.env("STRIPE_SECRET_KEY"):
        return "stripe"
    if b["payment_provider"] == "tap" and b["tap_merchant_id"] and config.env("TAP_SECRET_KEY"):
        return "tap"
    if config.PAYMENTS_TEST_MODE:
        return "test"
    return None


def fee(amount) -> Decimal:
    return money(Decimal(str(amount)) * Decimal(str(config.PLATFORM_FEE_PCT)) / 100)


def minor(amount, currency: str) -> int:
    places = 0 if currency in ZERO_DECIMAL else 3 if currency in THREE_DECIMAL else 2
    return int((Decimal(str(amount)) * (10 ** places)).quantize(Decimal(1)))


def create(c, b: dict, purpose: str, amount, *, quote_id=None, job_id=None, invoice_id=None, change_order_id=None, note=None) -> dict:
    """A pending online payment row. Reuses an open one for the same thing and amount (no double links)."""
    amount = money(amount)
    if amount <= 0:
        raise HTTPException(status_code=409, detail="nothing_to_pay")
    prov = provider_for(b)
    if not prov:
        raise HTTPException(status_code=409, detail="online_payments_off")
    existing = c.execute(text("""SELECT * FROM payments WHERE business_id = :b AND purpose = :p AND status = 'pending' AND provider = :pr
                                 AND amount = :a AND quote_id IS NOT DISTINCT FROM CAST(:q AS uuid) AND invoice_id IS NOT DISTINCT FROM CAST(:i AS uuid)
                                 AND change_order_id IS NOT DISTINCT FROM CAST(:co AS uuid) AND checkout_url IS NOT NULL
                                 AND created_at > now() - interval '20 hours' ORDER BY created_at DESC LIMIT 1"""),
                         {"b": b["id"], "p": purpose, "pr": prov, "a": amount, "q": quote_id, "i": invoice_id, "co": change_order_id}).mappings().first()
    if existing:
        return dict(existing)
    return dict(c.execute(text("""INSERT INTO payments (business_id, purpose, quote_id, job_id, invoice_id, change_order_id, provider, amount,
                                      currency, platform_fee, note)
                                  VALUES (:b, :p, :q, :j, :i, :co, :pr, :a, :cur, :fee, :n) RETURNING *"""),
                             {"b": b["id"], "p": purpose, "q": quote_id, "j": job_id, "i": invoice_id, "co": change_order_id, "pr": prov,
                              "a": amount, "cur": b["currency"], "fee": fee(amount) if prov in ("stripe", "tap") else 0, "n": note}).mappings().one())


def checkout_url(b: dict, p: dict, title: str, client: dict | None, return_url: str) -> str:
    """Make (or reuse) the provider's hosted checkout for a pending payment."""
    if p.get("checkout_url"):
        return p["checkout_url"]
    if p["provider"] == "test":
        from urllib.parse import quote
        url = f"{config.SITE_URL}/pay/test/{p['id']}?return={quote(return_url, safe='')}"
        ref = f"test_{p['id']}"
    elif p["provider"] == "stripe":
        data = {"mode": "payment", "success_url": return_url + "?paid=1", "cancel_url": return_url,
                "line_items[0][quantity]": 1, "line_items[0][price_data][currency]": p["currency"].lower(),
                "line_items[0][price_data][unit_amount]": minor(p["amount"], p["currency"]),
                "line_items[0][price_data][product_data][name]": title[:120],
                "payment_intent_data[application_fee_amount]": minor(p["platform_fee"], p["currency"]),
                "metadata[payment_id]": str(p["id"]), "payment_intent_data[metadata][payment_id]": str(p["id"])}
        if client and client.get("email"):
            data["customer_email"] = client["email"]
        r = _stripe("POST", "/checkout/sessions", data, account=b["stripe_account_id"])
        url, ref = r["url"], r["id"]
    elif p["provider"] == "tap":
        body = {"amount": float(p["amount"]), "currency": p["currency"], "customer_initiated": True, "threeDSecure": True,
                "save_card": False, "description": title[:120], "metadata": {"payment_id": str(p["id"])},
                "reference": {"transaction": str(p["id"])[:30], "order": str(p["id"])[:30]},
                "customer": {"first_name": (client or {}).get("name") or "Customer", "email": (client or {}).get("email") or None},
                "merchant": {"id": b["tap_merchant_id"]}, "source": {"id": "src_all"},
                "post": {"url": f"{config.API_URL}/webhooks/tap"}, "redirect": {"url": return_url + "?paid=1"}}
        r = _tap("POST", "/charges", body)
        url, ref = r["transaction"]["url"], r["id"]
    else:
        raise HTTPException(status_code=409, detail="online_payments_off")
    db.execute("UPDATE payments SET checkout_url = :u, provider_ref = :r WHERE id = :i", u=url, r=ref, i=p["id"])
    return url


def record_manual(c, b: dict, purpose: str, amount, method: str, *, job_id=None, invoice_id=None, quote_id=None, change_order_id=None, note=None) -> dict:
    return dict(c.execute(text("""INSERT INTO payments (business_id, purpose, quote_id, job_id, invoice_id, change_order_id, provider, amount,
                                      currency, status, paid_at, note)
                                  VALUES (:b, :p, :q, :j, :i, :co, :m, :a, :cur, 'paid', now(), :n) RETURNING *"""),
                             {"b": b["id"], "p": purpose, "q": quote_id, "j": job_id, "i": invoice_id, "co": change_order_id, "m": method,
                              "a": money(amount), "cur": b["currency"], "n": note}).mappings().one())


def mark_paid(payment_id: str, provider_ref: str | None = None) -> bool:
    """Idempotent. Returns True the first time. Updates the invoice status and tells the contractor."""
    with db.engine.begin() as c:
        p = c.execute(text("SELECT * FROM payments WHERE id = :i FOR UPDATE"), {"i": payment_id}).mappings().first()
        if not p or p["status"] == "paid":
            return False
        c.execute(text("UPDATE payments SET status = 'paid', paid_at = now(), provider_ref = coalesce(:r, provider_ref) WHERE id = :i"),
                  {"i": payment_id, "r": provider_ref})
        if p["invoice_id"]:
            refresh_invoice(c, p["invoice_id"])
        from app.util import log as act
        act(c, p["business_id"], None, f"payment.{p['purpose']}_paid", p["id"], amount=str(p["amount"]), provider=p["provider"])
    from app.services import alerts
    alerts.contractor(p["business_id"], f"Payment received: {p['currency']} {p['amount']:,.2f}",
                      f"A {p['purpose'].replace('_', ' ')} of {p['currency']} {p['amount']:,.2f} was paid ({p['provider']}).")
    return True


def paid_for_job(c, job_id) -> Decimal:
    return Decimal(str(c.execute(text("SELECT coalesce(sum(amount), 0) FROM payments WHERE job_id = :j AND status = 'paid'"),
                                 {"j": job_id}).scalar_one()))


def refresh_invoice(c, invoice_id) -> None:
    inv = c.execute(text("SELECT * FROM invoices WHERE id = :i"), {"i": invoice_id}).mappings().one()
    if inv["status"] == "void":
        return
    paid = paid_for_job(c, inv["job_id"])
    status = "paid" if paid >= inv["total"] else "partially_paid" if paid > 0 else inv["status"]
    c.execute(text("UPDATE invoices SET status = :s WHERE id = :i"), {"s": status, "i": invoice_id})


# ---------------------------------------------------------------- providers

def _stripe(method: str, path: str, data: dict | None = None, account: str | None = None) -> dict:
    headers = {"Authorization": f"Bearer {config.env('STRIPE_SECRET_KEY')}"}
    if account:
        headers["Stripe-Account"] = account
    r = httpx.request(method, STRIPE + path, data=data, headers=headers, timeout=20)
    body = r.json()
    if r.status_code >= 400:
        log.warning("Stripe %s %s -> %s %s", method, path, r.status_code, (body.get("error") or {}).get("code"))
        raise HTTPException(status_code=502, detail="payment_provider_error")
    return body


def _tap(method: str, path: str, body: dict | None = None) -> dict:
    r = httpx.request(method, TAP + path, json=body, headers={"Authorization": f"Bearer {config.env('TAP_SECRET_KEY')}"}, timeout=20)
    data = r.json() if r.content else {}
    if r.status_code >= 400:
        log.warning("Tap %s %s -> %s", method, path, r.status_code)
        raise HTTPException(status_code=502, detail="payment_provider_error")
    return data


def stripe_connect_link(b: dict) -> str:
    """Create the contractor's Express account once, then an onboarding link (Stripe collects identity and bank)."""
    if not config.env("STRIPE_SECRET_KEY"):
        raise HTTPException(status_code=503, detail="stripe_not_configured")
    acct = b["stripe_account_id"]
    if not acct:
        r = _stripe("POST", "/accounts", {"type": "express", "country": b["country"] if b["country"] in ("US", "CA") else "US",
                                          "email": b["email"] or "", "business_profile[name]": b["name"],
                                          "capabilities[card_payments][requested]": "true", "capabilities[transfers][requested]": "true",
                                          "metadata[business_id]": str(b["id"])})
        acct = r["id"]
        db.execute("UPDATE businesses SET stripe_account_id = :a, payment_provider = 'stripe' WHERE id = :b", a=acct, b=b["id"])
    link = _stripe("POST", "/account_links", {"account": acct, "type": "account_onboarding",
                                              "refresh_url": f"{config.SITE_URL}/dashboard/settings?stripe=refresh",
                                              "return_url": f"{config.SITE_URL}/dashboard/settings?stripe=done"})
    return link["url"]


def stripe_refresh(b: dict) -> bool:
    if not (b["stripe_account_id"] and config.env("STRIPE_SECRET_KEY")):
        return False
    a = _stripe("GET", f"/accounts/{b['stripe_account_id']}")
    db.execute("UPDATE businesses SET stripe_charges_enabled = :e WHERE id = :b", e=bool(a.get("charges_enabled")), b=b["id"])
    return bool(a.get("charges_enabled"))


def stripe_signature_ok(raw: bytes, header: str | None, secret: str | None, now: float | None = None) -> bool:
    if not secret or not header:
        return False
    parts = dict(p.split("=", 1) for p in header.split(",") if "=" in p)
    sigs = [p.split("=", 1)[1] for p in header.split(",") if p.startswith("v1=")]
    t = parts.get("t", "")
    if not t.isdigit() or abs((now or time.time()) - int(t)) > 300:
        return False
    expected = hmac.new(secret.encode(), f"{t}.".encode() + raw, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, s) for s in sigs)


def tap_charge_status(charge_id: str) -> tuple[str, str | None]:
    """(status, our payment id) from Tap itself, so a forged webhook can't mark anything paid."""
    r = _tap("GET", f"/charges/{charge_id}")
    return r.get("status", ""), (r.get("metadata") or {}).get("payment_id")
