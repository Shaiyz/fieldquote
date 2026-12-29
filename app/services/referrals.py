"""Referral program.

Who refers:
- Any FieldQuote user (kind 'user'): one code per user, made the first time they open Refer and earn.
- Call-center agents (kind 'agent'): created by the super admin under a call center. Their commission is paid to the center.

What they earn: a percent of every subscription payment (before tax) the referred company makes to FieldQuote through Paddle,
for N months from the day the company joined. A refund or chargeback adds a negative line.

Which percent and months apply, first match wins:
  1. the referrer's own override (super admin sets it per user or per agent)
  2. the agent's call center
  3. the platform default (referral_settings)
The percent is saved on each commission line, so changing it later never rewrites history.

Commissions can be paid out after the hold period (refund window). Payouts are recorded by hand by the super admin.
"""
import secrets
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import text

from app import config
from app.util import f, iso, money

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"   # no 0/O, 1/I: codes are read out on the phone
REFUND_ACTIONS = ("refund", "chargeback")


def new_code(c, prefix: str = "") -> str:
    for _ in range(20):
        code = (prefix + "".join(secrets.choice(ALPHABET) for _ in range(6)))[:12]
        if not c.execute(text("SELECT 1 FROM referrers WHERE code = :c"), {"c": code}).first():
            return code
    raise HTTPException(status_code=500, detail="code_exhausted")


def clean_code(code: str | None) -> str | None:
    s = "".join(ch for ch in (code or "").upper() if ch.isalnum())
    return s or None


def link(code: str) -> str:
    return f"{config.SITE_URL.rstrip('/')}/r/{code}"


DEFAULTS = {"id": 1, "enabled": True, "default_pct": Decimal("20"), "months": 12, "hold_days": 30}


def settings(c) -> dict:
    r = c.execute(text("SELECT * FROM referral_settings WHERE id = 1")).mappings().first()
    return dict(r) if r else dict(DEFAULTS)


def rate(c, ref: dict, s: dict | None = None) -> dict:
    """The percent and months that apply to this referrer, and where they come from."""
    s = s or settings(c)
    center = None
    if ref.get("call_center_id"):
        center = c.execute(text("SELECT commission_pct, months FROM call_centers WHERE id = :i"), {"i": ref["call_center_id"]}).mappings().first()
    if ref.get("commission_pct") is not None:
        pct, src = ref["commission_pct"], "referrer"
    elif center:
        pct, src = center["commission_pct"], "call_center"
    else:
        pct, src = s["default_pct"], "default"
    months = ref.get("months") or (center["months"] if center and center["months"] else None) or s["months"]
    return {"pct": Decimal(str(pct)), "months": int(months), "source": src}


def for_user(c, user: dict) -> dict:
    """The user's own referrer row, made on first use."""
    r = c.execute(text("SELECT * FROM referrers WHERE user_id = :u"), {"u": user["id"]}).mappings().first()
    if r:
        return dict(r)
    return dict(c.execute(text("""INSERT INTO referrers (code, kind, user_id, name, email) VALUES (:c, 'user', :u, :n, :e)
                                  ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id RETURNING *"""),
                          {"c": new_code(c), "u": user["id"], "n": user.get("name"), "e": user["email"]}).mappings().one())


def find_active(c, code: str | None) -> dict | None:
    code = clean_code(code)
    if not code:
        return None
    r = c.execute(text("""SELECT r.*, cc.active AS center_active, cc.name AS center_name FROM referrers r
                          LEFT JOIN call_centers cc ON cc.id = r.call_center_id WHERE r.code = :c"""), {"c": code}).mappings().first()
    if not r or not r["active"] or r["center_active"] is False:
        return None
    return dict(r)


def attach(c, business_id, code: str | None, user_id) -> dict | None:
    """At onboarding: link the new company to the referrer behind the code. Your own code doesn't count."""
    if not clean_code(code):
        return None
    if not settings(c)["enabled"]:
        return None
    r = find_active(c, code)
    if not r:
        raise HTTPException(status_code=422, detail="bad_referral_code")
    if r["user_id"] and str(r["user_id"]) == str(user_id):
        raise HTTPException(status_code=422, detail="own_referral_code")
    c.execute(text("UPDATE businesses SET referred_by = :r, referred_at = now() WHERE id = :b AND referred_by IS NULL"),
              {"r": r["id"], "b": business_id})
    return r


def _ts(v: str | None) -> datetime:
    return datetime.fromisoformat((v or datetime.now(timezone.utc).isoformat()).replace("Z", "+00:00"))


def _minor(v) -> Decimal:
    return (Decimal(str(v or 0)) / 100).quantize(Decimal("0.01"))


def record_transaction(c, tx: dict, occurred: str | None = None) -> str:
    """Paddle transaction.completed: the referred company paid us. Adds the commission line once."""
    business = c.execute(text("""SELECT b.id, b.referred_by, b.referred_at FROM businesses b
                                 WHERE b.id = CAST(:b AS uuid) OR (CAST(:s AS text) IS NOT NULL AND b.paddle_subscription_id = :s)
                                    OR (CAST(:cu AS text) IS NOT NULL AND b.paddle_customer_id = :cu) LIMIT 1"""),
                         {"b": (tx.get("custom_data") or {}).get("business_id"), "s": tx.get("subscription_id"),
                          "cu": tx.get("customer_id")}).mappings().first()
    if not business:
        return "referral:no_business"
    if not business["referred_by"]:
        return "referral:not_referred"
    s = settings(c)
    if not s["enabled"]:
        return "referral:program_off"
    ref = dict(c.execute(text("SELECT * FROM referrers WHERE id = :r"), {"r": business["referred_by"]}).mappings().one())
    r = rate(c, ref, s)
    earned = _ts(tx.get("billed_at") or tx.get("updated_at") or occurred)
    joined = business["referred_at"] or earned
    if earned > joined + timedelta(days=round(r["months"] * 30.44)):
        return "referral:window_over"
    totals = (tx.get("details") or {}).get("totals") or {}
    base = _minor(totals.get("subtotal")) - _minor(totals.get("discount"))
    if base <= 0:
        return "referral:nothing_paid"
    amount = money(base * r["pct"] / 100)
    hit = c.execute(text("""INSERT INTO referral_commissions (referrer_id, call_center_id, business_id, source, kind, base_amount, pct, amount,
                                currency, earned_at, payable_after)
                            VALUES (:r, :cc, :b, :src, 'earned', :base, :pct, :amt, :cur, :e, :pa)
                            ON CONFLICT (source, kind) DO NOTHING RETURNING id"""),
                    {"r": ref["id"], "cc": ref["call_center_id"], "b": business["id"], "src": tx.get("id"), "base": base, "pct": r["pct"],
                     "amt": amount, "cur": (tx.get("currency_code") or "USD").upper(), "e": earned,
                     "pa": earned + timedelta(days=s["hold_days"])}).first()
    return "referral:earned" if hit else "referral:duplicate"


def record_refund(c, adj: dict) -> str:
    """Paddle adjustment (approved refund or chargeback): take back the matching share of the commission."""
    if adj.get("action") not in REFUND_ACTIONS or adj.get("status") != "approved":
        return "referral:adjustment_ignored"
    orig = c.execute(text("SELECT * FROM referral_commissions WHERE source = :t AND kind = 'earned' AND NOT void"),
                     {"t": adj.get("transaction_id")}).mappings().first()
    if not orig:
        return "referral:no_commission"
    base = _minor((adj.get("totals") or {}).get("subtotal"))
    if base <= 0:
        return "referral:nothing_refunded"
    base = min(base, orig["base_amount"])
    now = datetime.now(timezone.utc)
    hit = c.execute(text("""INSERT INTO referral_commissions (referrer_id, call_center_id, business_id, source, kind, base_amount, pct, amount,
                                currency, note, earned_at, payable_after)
                            VALUES (:r, :cc, :b, :src, 'reversed', :base, :pct, :amt, :cur, :note, :e, :e)
                            ON CONFLICT (source, kind) DO NOTHING RETURNING id"""),
                    {"r": orig["referrer_id"], "cc": orig["call_center_id"], "b": orig["business_id"], "src": adj.get("id"),
                     "base": -base, "pct": orig["pct"], "amt": -money(base * orig["pct"] / 100), "cur": orig["currency"],
                     "note": f"{adj.get('action')} of {orig['source']}", "e": now}).first()
    return "referral:reversed" if hit else "referral:duplicate"


def payee_filter(referrer_id=None, call_center_id=None) -> tuple[str, dict]:
    """Agents' lines belong to their center; a user referrer is paid on lines with no center."""
    if call_center_id:
        return "rc.call_center_id = :payee", {"payee": call_center_id}
    return "rc.referrer_id = :payee AND rc.call_center_id IS NULL", {"payee": referrer_id}


def balance(c, referrer_id=None, call_center_id=None) -> dict:
    where, p = payee_filter(referrer_id, call_center_id)
    r = c.execute(text(f"""SELECT coalesce(sum(amount) FILTER (WHERE kind <> 'reversed'), 0) AS earned,
                                  coalesce(sum(amount) FILTER (WHERE payout_id IS NULL AND payable_after <= now()), 0) AS available,
                                  coalesce(sum(amount) FILTER (WHERE payout_id IS NULL AND payable_after > now()), 0) AS held,
                                  coalesce(sum(amount) FILTER (WHERE payout_id IS NOT NULL), 0) AS paid
                           FROM referral_commissions rc WHERE {where} AND NOT rc.void"""), p).mappings().one()
    return {k: f(money(v)) for k, v in r.items()}


def commission_out(r: dict) -> dict:
    return {"id": str(r["id"]), "kind": r["kind"], "business": r.get("business_name"), "businessId": str(r["business_id"]),
            "referrer": r.get("referrer_name") or r.get("referrer_code"), "referrerId": str(r["referrer_id"]),
            "callCenterId": str(r["call_center_id"]) if r["call_center_id"] else None, "base": f(r["base_amount"]), "pct": f(r["pct"]),
            "amount": f(r["amount"]), "currency": r["currency"], "note": r["note"], "earnedAt": iso(r["earned_at"]),
            "payableAfter": iso(r["payable_after"]), "void": r["void"], "paid": r["payout_id"] is not None,
            "status": "void" if r["void"] else "paid" if r["payout_id"] else ("held" if r["payable_after"] > datetime.now(timezone.utc) else "available")}


COMMISSION_SQL = """SELECT rc.*, b.name AS business_name, r.name AS referrer_name, r.code AS referrer_code FROM referral_commissions rc
                    JOIN businesses b ON b.id = rc.business_id JOIN referrers r ON r.id = rc.referrer_id"""


def commissions(c, where: str, p: dict, limit: int = 200) -> list[dict]:
    return [commission_out(dict(r)) for r in c.execute(text(f"{COMMISSION_SQL} WHERE {where} ORDER BY rc.earned_at DESC LIMIT {int(limit)}"), p).mappings()]


def referred_businesses(c, where: str, p: dict) -> list[dict]:
    rows = c.execute(text(f"""SELECT b.id, b.name, b.trade, b.country, b.plan, b.plan_status, b.referred_at, r.id AS referrer_id,
                                     coalesce(r.name, r.code) AS referrer,
                                     (SELECT coalesce(sum(amount), 0) FROM referral_commissions x WHERE x.business_id = b.id AND NOT x.void) AS earned
                              FROM businesses b JOIN referrers r ON r.id = b.referred_by WHERE {where} ORDER BY b.referred_at DESC NULLS LAST LIMIT 500"""), p).mappings()
    return [{"id": str(r["id"]), "name": r["name"], "trade": r["trade"], "country": r["country"], "plan": r["plan"], "status": r["plan_status"],
             "referredAt": iso(r["referred_at"]), "referrerId": str(r["referrer_id"]), "referrer": r["referrer"], "earned": f(money(r["earned"]))} for r in rows]


def payouts(c, where: str, p: dict) -> list[dict]:
    rows = c.execute(text(f"""SELECT po.*, r.name AS referrer_name, r.code AS referrer_code, cc.name AS center_name FROM referral_payouts po
                              LEFT JOIN referrers r ON r.id = po.referrer_id LEFT JOIN call_centers cc ON cc.id = po.call_center_id
                              WHERE {where} ORDER BY po.paid_at DESC LIMIT 200"""), p).mappings()
    return [{"id": str(r["id"]), "payee": r["center_name"] or r["referrer_name"] or r["referrer_code"],
             "referrerId": str(r["referrer_id"]) if r["referrer_id"] else None, "callCenterId": str(r["call_center_id"]) if r["call_center_id"] else None,
             "amount": f(r["amount"]), "currency": r["currency"], "method": r["method"], "reference": r["reference"], "note": r["note"],
             "paidAt": iso(r["paid_at"])} for r in rows]


def pay_out(c, admin_id, referrer_id=None, call_center_id=None, method="bank_transfer", reference=None, note=None) -> dict:
    """Record a payout of everything available for this payee and mark those lines paid."""
    where, p = payee_filter(referrer_id, call_center_id)
    lines = c.execute(text(f"""SELECT id, amount, currency FROM referral_commissions rc
                               WHERE {where} AND NOT rc.void AND rc.payout_id IS NULL AND rc.payable_after <= now() FOR UPDATE"""), p).mappings().all()
    total = money(sum((Decimal(str(x["amount"])) for x in lines), Decimal(0)))
    if total <= 0:
        raise HTTPException(status_code=409, detail="nothing_to_pay")
    po = c.execute(text("""INSERT INTO referral_payouts (referrer_id, call_center_id, amount, currency, method, reference, note, created_by)
                           VALUES (:r, :cc, :a, :cur, :m, :ref, :n, :u) RETURNING *"""),
                   {"r": None if call_center_id else referrer_id, "cc": call_center_id, "a": total, "cur": lines[0]["currency"],
                    "m": method, "ref": reference, "n": note, "u": admin_id}).mappings().one()
    c.execute(text("UPDATE referral_commissions SET payout_id = :p WHERE id = ANY(:ids)"), {"p": po["id"], "ids": [x["id"] for x in lines]})
    return dict(po)
