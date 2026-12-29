"""Home numbers for the contractor, payment setup (Stripe Connect / Tap / bank only), activity, super admin list."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app import config, db
from app.deps import current_user, member, owner
from app.services import payments
from app.util import f, iso, number

router = APIRouter(prefix="/api/v1", tags=["dashboard"])


@router.get("/dashboard")
def dashboard(days: int = 30, user: dict = Depends(member)):
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"])
    p = {"b": b["id"], "d": max(1, min(days, 365))}
    q = db.row("""SELECT count(*) AS created,
                         count(*) FILTER (WHERE sent_at IS NOT NULL) AS sent,
                         count(*) FILTER (WHERE status = 'approved') AS approved,
                         count(*) FILTER (WHERE status = 'declined') AS declined,
                         percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM sent_at - created_at) / 60)
                             FILTER (WHERE sent_at IS NOT NULL) AS minutes_to_send
                  FROM quotes WHERE business_id = :b AND created_at > now() - make_interval(days => :d)""", **p)
    money = db.row("""SELECT coalesce(sum(amount) FILTER (WHERE status = 'paid' AND paid_at > now() - make_interval(days => :d)), 0) AS collected,
                             coalesce(sum(amount) FILTER (WHERE status = 'paid' AND purpose = 'deposit' AND paid_at > now() - make_interval(days => :d)), 0) AS deposits
                      FROM payments WHERE business_id = :b""", **p)
    won = db.row("""SELECT coalesce(sum(quoted_total), 0) AS won FROM jobs WHERE business_id = :b AND created_at > now() - make_interval(days => :d)""", **p)
    open_bal = db.rows("""SELECT i.total, (SELECT coalesce(sum(amount), 0) FROM payments WHERE job_id = i.job_id AND status = 'paid') AS paid
                          FROM invoices i WHERE i.business_id = :b AND i.status IN ('sent','partially_paid')""", b=b["id"])
    jobs = db.row("""SELECT count(*) FILTER (WHERE status IN ('scheduled','in_progress')) AS open,
                            count(*) FILTER (WHERE status = 'completed') AS done FROM jobs WHERE business_id = :b""", b=b["id"])
    sent = q["sent"] or 0
    decided = (q["approved"] or 0) + (q["declined"] or 0)
    recent = db.rows("SELECT action, ref_id, details, at FROM activity WHERE business_id = :b ORDER BY at DESC LIMIT 15", b=b["id"])
    waiting = db.rows("""SELECT id, number, title, status, sent_at FROM quotes WHERE business_id = :b AND status IN ('sent','viewed')
                         ORDER BY sent_at DESC NULLS LAST LIMIT 8""", b=b["id"])
    return {"currency": b["currency"], "days": p["d"],
            "quotes": {"created": q["created"], "sent": sent, "approved": q["approved"], "winRate": round((q["approved"] or 0) / decided * 100, 1) if decided else None,
                       "medianMinutesToSend": round(float(q["minutes_to_send"]), 1) if q["minutes_to_send"] is not None else None},
            "money": {"won": f(won["won"]), "collected": f(money["collected"]), "deposits": f(money["deposits"]),
                      "outstanding": round(sum(max(0.0, float(r["total"]) - float(r["paid"])) for r in open_bal), 2)},
            "jobs": {"open": jobs["open"], "completed": jobs["done"]},
            "waiting": [{"id": str(w["id"]), "number": number("Q", w["number"]), "title": w["title"], "status": w["status"], "sentAt": iso(w["sent_at"])} for w in waiting],
            "activity": [{"action": r["action"], "refId": str(r["ref_id"]) if r["ref_id"] else None, "details": r["details"], "at": iso(r["at"])} for r in recent]}


@router.get("/payments/settings")
def payment_settings(user: dict = Depends(member)):
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"])
    return {"provider": b["payment_provider"], "active": payments.provider_for(b), "platformFeePct": config.PLATFORM_FEE_PCT,
            "stripe": {"available": bool(config.env("STRIPE_SECRET_KEY")), "connected": bool(b["stripe_account_id"]), "chargesEnabled": b["stripe_charges_enabled"]},
            "tap": {"available": bool(config.env("TAP_SECRET_KEY")), "merchantId": b["tap_merchant_id"]},
            "testMode": config.PAYMENTS_TEST_MODE, "bankDetails": b["bank_details"]}


@router.post("/payments/stripe/connect")
def stripe_connect(user: dict = Depends(owner)):
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"])
    return {"url": payments.stripe_connect_link(b)}


@router.post("/payments/stripe/refresh")
def stripe_refresh(user: dict = Depends(owner)):
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"])
    payments.stripe_refresh(b)
    return payment_settings(user)


class ProviderIn(BaseModel):
    provider: Literal["none", "stripe", "tap", "manual"]
    tapMerchantId: str | None = Field(default=None, max_length=60)


@router.post("/payments/settings")
def set_provider(body: ProviderIn, user: dict = Depends(owner)):
    if body.provider == "tap" and not (body.tapMerchantId or "").strip():
        raise HTTPException(status_code=422, detail="tap_merchant_required")
    db.execute("UPDATE businesses SET payment_provider = :p, tap_merchant_id = coalesce(:t, tap_merchant_id) WHERE id = :b",
               p=body.provider, t=(body.tapMerchantId or "").strip() or None, b=user["business_id"])
    return payment_settings(user)


@router.get("/payments")
def list_payments(user: dict = Depends(member)):
    rows = db.rows("""SELECT p.*, j.number AS job_no, j.title AS job_title FROM payments p LEFT JOIN jobs j ON j.id = p.job_id
                      WHERE p.business_id = :b ORDER BY p.created_at DESC LIMIT 300""", b=user["business_id"])
    return {"payments": [{"id": str(r["id"]), "purpose": r["purpose"], "method": r["provider"], "amount": f(r["amount"]), "fee": f(r["platform_fee"]),
                          "currency": r["currency"], "status": r["status"], "createdAt": iso(r["created_at"]), "paidAt": iso(r["paid_at"]),
                          "job": {"id": str(r["job_id"]), "number": number("J", r["job_no"]), "title": r["job_title"]} if r["job_id"] else None} for r in rows]}


@router.get("/admin/businesses")
def admin_businesses(user: dict = Depends(current_user)):
    if user["role"] != "super_admin":
        raise HTTPException(status_code=403, detail="super_admin_only")
    rows = db.rows("""SELECT b.id, b.name, b.trade, b.country, b.plan, b.plan_status, b.created_at, b.referred_at,
                             r.code AS ref_code, coalesce(r.name, r.email, r.code) AS ref_name, cc.name AS ref_center,
                             (SELECT count(*) FROM quotes q WHERE q.business_id = b.id) AS quotes,
                             (SELECT coalesce(sum(amount), 0) FROM payments p WHERE p.business_id = b.id AND p.status = 'paid') AS processed
                      FROM businesses b LEFT JOIN referrers r ON r.id = b.referred_by LEFT JOIN call_centers cc ON cc.id = r.call_center_id
                      ORDER BY b.created_at DESC LIMIT 500""")
    return {"businesses": [{"id": str(r["id"]), "name": r["name"], "trade": r["trade"], "country": r["country"], "plan": r["plan"], "status": r["plan_status"],
                            "quotes": r["quotes"], "processed": f(r["processed"]), "createdAt": iso(r["created_at"]),
                            "referral": {"code": r["ref_code"], "name": r["ref_name"], "callCenter": r["ref_center"], "at": iso(r["referred_at"])} if r["ref_code"] else None}
                           for r in rows]}
