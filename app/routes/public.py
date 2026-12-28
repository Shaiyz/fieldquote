"""Pages the homeowner opens from a link (no account): view a quote, pick an option and add-ons, sign, pay the deposit;
sign change orders; pay an invoice balance. The token in the link is the only key, so no internal costs ever go out."""
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import text

from app import config, db
from app.services import alerts, payments, pricing, quotes as Q, sign
from app.services.jobs import create_from_quote, change_order_out, invoice_out
from app.util import f, log, number, uid

router = APIRouter(prefix="/api/v1/public", tags=["public"])


def brand(b: dict) -> dict:
    return {"name": b["name"], "trade": b["trade"], "phone": b["phone"], "email": b["email"], "address": b["address"],
            "licenseNo": b["license_no"], "locale": b["locale"], "terms": b["terms"], "bankDetails": b["bank_details"],
            "hasLogo": bool(b["logo_path"]), "onlinePayments": payments.provider_for(b) is not None,
            "testPayments": payments.provider_for(b) == "test"}


def _quote(token: str) -> tuple[dict, dict]:
    q = Q.load(None, token=token[:64])
    return q, db.row("SELECT * FROM businesses WHERE id = :b", b=q["business_id"])


def _deposit_state(q: dict) -> dict:
    p = db.rows("SELECT status, amount FROM payments WHERE quote_id = :q AND purpose = 'deposit' ORDER BY created_at", q=q["id"])
    paid = sum(float(x["amount"]) for x in p if x["status"] == "paid")
    return {"paid": paid}


@router.get("/quotes/{token}")
def view_quote(token: str):
    q, b = _quote(token)
    if q["status"] == "sent":
        db.execute("UPDATE quotes SET status = 'viewed', viewed_at = now() WHERE id = :q AND status = 'sent'", q=q["id"])
        alerts.contractor(b["id"], f"{q['client']['name'] if q['client'] else 'Your client'} opened quote {number('Q', q['number'])}",
                          f"{q['title']}: they're looking at it now.", f"{config.SITE_URL}/dashboard/quotes/{q['id']}")
        q = Q.load(None, token=token)
    if q["status"] == "draft":
        raise HTTPException(status_code=404, detail="not_found")
    o = Q.out(q, internal=False)
    total = 0
    if q["status"] == "approved":
        total = pricing.totals(Q.chosen_lines(q), q["tax_rate"], q["deposit_pct"])["deposit"]
    return {"business": brand(b), "quote": o, "deposit": {"due": total, **_deposit_state(q)}}


class ApproveIn(BaseModel):
    optionId: str
    addonIds: list[str] = Field(default_factory=list, max_length=20)
    signerName: str = Field(min_length=2, max_length=160)
    signerEmail: str | None = Field(default=None, max_length=200)
    signature: str | None = Field(default=None, max_length=300_000)   # drawn signature as a PNG data URL
    agree: bool


@router.post("/quotes/{token}/approve")
def approve(token: str, body: ApproveIn, request: Request):
    if not body.agree:
        raise HTTPException(status_code=422, detail="must_agree")
    q, b = _quote(token)
    if q["status"] not in ("sent", "viewed"):
        raise HTTPException(status_code=409, detail=f"quote_{q['status']}")
    from datetime import date
    if q["valid_until"] and q["valid_until"] < date.today():
        db.execute("UPDATE quotes SET status = 'expired' WHERE id = :q", q=q["id"])
        raise HTTPException(status_code=409, detail="quote_expired")
    opt = next((o for o in q["options"] if str(o["id"]) == uid(body.optionId)), None)
    if not opt:
        raise HTTPException(status_code=404, detail="option_not_found")
    addon_ids = {uid(a) for a in body.addonIds}
    if not addon_ids <= {str(a["id"]) for a in q["addons"]}:
        raise HTTPException(status_code=404, detail="addon_not_found")
    lines = Q.chosen_lines(q, opt["id"], addon_ids)
    t = pricing.totals(lines, q["tax_rate"], q["deposit_pct"])
    snapshot = {"quote": number("Q", q["number"]), "business": b["name"], "title": q["title"], "scope": q["scope"], "option": opt["name"],
                "lines": [Q.line_out(ln, False) for ln in lines], "currency": q["currency"],
                "totals": {k: t[k] for k in ("subtotal", "tax", "total", "deposit")}, "terms": b["terms"]}
    with db.engine.begin() as c:
        locked = c.execute(text("SELECT status FROM quotes WHERE id = :q FOR UPDATE"), {"q": q["id"]}).scalar_one()
        if locked not in ("sent", "viewed"):
            raise HTTPException(status_code=409, detail=f"quote_{locked}")
        sid, h = sign.record(c, b["id"], "quote", q["id"], snapshot, body.signerName, body.signerEmail, body.signature,
                             request.client.host if request.client else None, request.headers.get("user-agent"))
        c.execute(text("UPDATE quote_lines SET addon_selected = (id = ANY(CAST(:ids AS uuid[]))) WHERE quote_id = :q AND is_addon"),
                  {"ids": list(addon_ids), "q": q["id"]})
        c.execute(text("UPDATE quotes SET status = 'approved', approved_at = now(), selected_option_id = :o WHERE id = :q"), {"o": opt["id"], "q": q["id"]})
        job_id = create_from_quote(c, b, q, lines, t)
        log(c, b["id"], None, "quote.approved", q["id"], option=opt["name"], total=t["total"], signature=str(sid), hash=h)
    alerts.contractor(b["id"], f"Approved: {q['title']} ({q['currency']} {t['total']:,.2f})",
                      f"{body.signerName} signed quote {number('Q', q['number'])}, option {opt['name']}. A job was created.",
                      f"{config.SITE_URL}/dashboard/jobs/{job_id}")
    out = {"approved": True, "total": t["total"], "deposit": t["deposit"], "checkoutUrl": None}
    if t["deposit"] > 0 and payments.provider_for(b):
        out["checkoutUrl"] = deposit_link(token)["checkoutUrl"]
    return out


@router.post("/quotes/{token}/deposit")
def deposit_link(token: str):
    q, b = _quote(token)
    if q["status"] != "approved":
        raise HTTPException(status_code=409, detail="not_approved")
    t = pricing.totals(Q.chosen_lines(q), q["tax_rate"], q["deposit_pct"])
    due = round(t["deposit"] - _deposit_state(q)["paid"], 2)
    job = db.row("SELECT id FROM jobs WHERE quote_id = :q", q=q["id"])
    with db.engine.begin() as c:
        p = payments.create(c, b, "deposit", due, quote_id=q["id"], job_id=job["id"] if job else None)
    url = payments.checkout_url(b, p, f"Deposit: {q['title']} ({number('Q', q['number'])})", q["client"], f"{config.SITE_URL}/q/{token}")
    return {"checkoutUrl": url, "amount": due}


class DeclineIn(BaseModel):
    reason: str | None = Field(default=None, max_length=1000)


@router.post("/quotes/{token}/decline")
def decline(token: str, body: DeclineIn):
    q, b = _quote(token)
    if q["status"] not in ("sent", "viewed"):
        raise HTTPException(status_code=409, detail=f"quote_{q['status']}")
    db.execute("UPDATE quotes SET status = 'declined', declined_at = now(), decline_reason = :r WHERE id = :q", r=body.reason, q=q["id"])
    alerts.contractor(b["id"], f"Declined: {q['title']}", f"Reason: {body.reason or 'not given'}", f"{config.SITE_URL}/dashboard/quotes/{q['id']}")
    return {"declined": True}


# ---------------------------------------------------------------- change orders

def _co(token: str):
    co = db.row("SELECT * FROM change_orders WHERE public_token = :t", t=token[:64])
    if not co or co["status"] == "draft":
        raise HTTPException(status_code=404, detail="not_found")
    return co, db.row("SELECT * FROM businesses WHERE id = :b", b=co["business_id"])


@router.get("/change-orders/{token}")
def view_change_order(token: str):
    co, b = _co(token)
    job = db.row("SELECT title, number FROM jobs WHERE id = :j", j=co["job_id"])
    return {"business": brand(b), "currency": b["currency"], "job": {"title": job["title"], "number": number("J", job["number"])},
            "changeOrder": change_order_out(co, b, internal=False)}


class SignIn(BaseModel):
    signerName: str = Field(min_length=2, max_length=160)
    signerEmail: str | None = Field(default=None, max_length=200)
    signature: str | None = Field(default=None, max_length=300_000)
    agree: bool
    decision: Literal["approve", "decline"] = "approve"


@router.post("/change-orders/{token}/sign")
def sign_change_order(token: str, body: SignIn, request: Request):
    co, b = _co(token)
    if co["status"] != "sent":
        raise HTTPException(status_code=409, detail=f"change_order_{co['status']}")
    if body.decision == "decline":
        db.execute("UPDATE change_orders SET status = 'declined' WHERE id = :i", i=co["id"])
        alerts.contractor(b["id"], f"Change order declined: {co['title']}", "The client declined it.")
        return {"declined": True}
    if not body.agree:
        raise HTTPException(status_code=422, detail="must_agree")
    out = change_order_out(co, b, internal=False)
    snapshot = {"changeOrder": out["number"], "business": b["name"], "title": co["title"], "reason": co["reason"], "lines": out["lines"],
                "currency": b["currency"], "totals": out["totals"]}
    with db.engine.begin() as c:
        sign.record(c, b["id"], "change_order", co["id"], snapshot, body.signerName, body.signerEmail, body.signature,
                    request.client.host if request.client else None, request.headers.get("user-agent"))
        c.execute(text("UPDATE change_orders SET status = 'approved', approved_at = now() WHERE id = :i AND status = 'sent'"), {"i": co["id"]})
        log(c, b["id"], None, "change_order.approved", co["id"], total=out["totals"]["total"])
    alerts.contractor(b["id"], f"Change order approved: {co['title']}", f"{body.signerName} signed {out['number']} ({b['currency']} {out['totals']['total']:,.2f}).",
                      f"{config.SITE_URL}/dashboard/jobs/{co['job_id']}")
    return {"approved": True, "total": out["totals"]["total"]}


@router.post("/change-orders/{token}/pay")
def pay_change_order(token: str):
    co, b = _co(token)
    if co["status"] != "approved":
        raise HTTPException(status_code=409, detail="not_approved")
    amount = change_order_out(co, b, internal=False)["totals"]["total"]
    with db.engine.begin() as c:
        p = payments.create(c, b, "change_order", amount, job_id=co["job_id"], change_order_id=co["id"])
    return {"checkoutUrl": payments.checkout_url(b, p, f"Change order: {co['title']}", None, f"{config.SITE_URL}/co/{token}"), "amount": amount}


# ---------------------------------------------------------------- invoices

def _inv(token: str):
    inv = db.row("SELECT * FROM invoices WHERE public_token = :t", t=token[:64])
    if not inv or inv["status"] in ("draft", "void"):
        raise HTTPException(status_code=404, detail="not_found")
    return inv, db.row("SELECT * FROM businesses WHERE id = :b", b=inv["business_id"])


@router.get("/invoices/{token}")
def view_invoice(token: str):
    inv, b = _inv(token)
    return {"business": brand(b), "invoice": invoice_out(inv, internal=False)}


@router.post("/invoices/{token}/pay")
def pay_invoice(token: str):
    inv, b = _inv(token)
    o = invoice_out(inv, internal=False)
    if o["balance"] <= 0:
        raise HTTPException(status_code=409, detail="nothing_to_pay")
    client = db.row("SELECT * FROM clients WHERE id = :c", c=inv["client_id"]) if inv["client_id"] else None
    with db.engine.begin() as c:
        p = payments.create(c, b, "balance", o["balance"], job_id=inv["job_id"], invoice_id=inv["id"])
    return {"checkoutUrl": payments.checkout_url(b, p, f"Invoice {o['number']}", client, f"{config.SITE_URL}/i/{token}"), "amount": o["balance"]}


# ---------------------------------------------------------------- test checkout (dev only)

@router.get("/test-pay/{pid}")
def test_payment(pid: str):
    if not config.PAYMENTS_TEST_MODE:
        raise HTTPException(status_code=404, detail="not_found")
    p = db.row("SELECT p.*, b.name AS business FROM payments p JOIN businesses b ON b.id = p.business_id WHERE p.id = :i AND p.provider = 'test'", i=uid(pid))
    if not p:
        raise HTTPException(status_code=404, detail="not_found")
    return {"amount": f(p["amount"]), "currency": p["currency"], "business": p["business"], "purpose": p["purpose"], "status": p["status"]}


@router.post("/test-pay/{pid}/complete")
def complete_test_payment(pid: str):
    if not config.PAYMENTS_TEST_MODE:
        raise HTTPException(status_code=404, detail="not_found")
    if not db.row("SELECT 1 FROM payments WHERE id = :i AND provider = 'test'", i=uid(pid)):
        raise HTTPException(status_code=404, detail="not_found")
    payments.mark_paid(uid(pid))
    return {"paid": True}
