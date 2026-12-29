"""Referral program endpoints: a user's own Refer and earn page, the super admin's controls, public code and partner pages.

Super admin can:
- set the platform default percent, months and hold period, or switch the program off
- override percent / months for one user or one agent
- create call centers with their own percent (applies to all their agents), add agents, share a read-only portal link
- attach or change the referrer of a company, add manual adjustments, void a line, and record payouts
"""
import secrets
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text

from app import db
from app.deps import current_user, member
from app.services import referrals as R
from app.util import f, iso, log, money, uid

router = APIRouter(prefix="/api/v1", tags=["referrals"])


def super_admin(user: dict = Depends(current_user)) -> dict:
    if user["role"] != "super_admin":
        raise HTTPException(status_code=403, detail="super_admin_only")
    return user


def referrer_out(c, r: dict, s: dict | None = None, stats: bool = True) -> dict:
    rt = R.rate(c, r, s)
    out = {"id": str(r["id"]), "code": r["code"], "kind": r["kind"], "link": R.link(r["code"]), "name": r["name"], "email": r["email"],
           "phone": r["phone"], "userId": str(r["user_id"]) if r["user_id"] else None,
           "callCenterId": str(r["call_center_id"]) if r["call_center_id"] else None, "commissionPct": f(r["commission_pct"]),
           "months": r["months"], "payoutDetails": r["payout_details"], "active": r["active"], "createdAt": iso(r["created_at"]),
           "effective": {"pct": f(rt["pct"]), "months": rt["months"], "source": rt["source"]}}
    if stats:
        st = c.execute(text("""SELECT (SELECT count(*) FROM businesses WHERE referred_by = :r) AS referred,
                                      (SELECT count(*) FROM businesses WHERE referred_by = :r AND plan_status = 'active') AS paying,
                                      (SELECT coalesce(sum(amount), 0) FROM referral_commissions WHERE referrer_id = :r AND NOT void) AS earned"""),
                       {"r": r["id"]}).mappings().one()
        out.update(referred=st["referred"], paying=st["paying"], earned=f(money(st["earned"])))
        if r["kind"] == "user":
            out["balance"] = R.balance(c, referrer_id=r["id"])
    return out


# ---------------------------------------------------------------- the user's own page

@router.get("/referrals/me")
def my_referrals(user: dict = Depends(member)):
    with db.engine.begin() as c:
        s = R.settings(c)
        r = R.for_user(c, user)
        return {"enabled": s["enabled"], "holdDays": s["hold_days"], "referrer": referrer_out(c, r, s),
                "businesses": R.referred_businesses(c, "b.referred_by = :r", {"r": r["id"]}),
                "commissions": R.commissions(c, "rc.referrer_id = :r", {"r": r["id"]}, 100),
                "payouts": R.payouts(c, "po.referrer_id = :r", {"r": r["id"]})}


class PayoutDetailsIn(BaseModel):
    payoutDetails: str | None = Field(default=None, max_length=1000)


@router.post("/referrals/me")
def my_payout_details(body: PayoutDetailsIn, user: dict = Depends(member)):
    with db.engine.begin() as c:
        r = R.for_user(c, user)
        c.execute(text("UPDATE referrers SET payout_details = :p WHERE id = :i"), {"p": (body.payoutDetails or "").strip() or None, "i": r["id"]})
    return my_referrals(user)


# ---------------------------------------------------------------- public

@router.get("/public/referral-program")
def program():
    """Default terms, for the public demo's earnings example."""
    with db.engine.connect() as c:
        s = R.settings(c)
        return {"enabled": s["enabled"], "defaultPct": f(s["default_pct"]), "months": s["months"], "holdDays": s["hold_days"]}


@router.get("/public/referral/{code}")
def check_code(code: str):
    with db.engine.connect() as c:
        if not R.settings(c)["enabled"]:
            return {"valid": False}
        r = R.find_active(c, code)
        if not r:
            return {"valid": False}
        name = r["name"]
        if r["kind"] == "user":
            b = c.execute(text("SELECT b.name FROM users u JOIN businesses b ON b.id = u.business_id WHERE u.id = :u"), {"u": r["user_id"]}).first()
            name = b[0] if b else name
        return {"valid": True, "code": r["code"], "invitedBy": name or r["center_name"]}


@router.get("/public/partners/{token}")
def partner_portal(token: str):
    with db.engine.connect() as c:
        cc = c.execute(text("SELECT * FROM call_centers WHERE portal_token = :t AND active"), {"t": token}).mappings().first()
        if not cc:
            raise HTTPException(status_code=404, detail="not_found")
        s = R.settings(c)
        agents = [referrer_out(c, dict(a), s) for a in c.execute(text("SELECT * FROM referrers WHERE call_center_id = :c AND active ORDER BY name"), {"c": cc["id"]}).mappings()]
        for a in agents:
            a.pop("payoutDetails", None)
        businesses = R.referred_businesses(c, "r.call_center_id = :c", {"c": cc["id"]})
        return {"callCenter": {"name": cc["name"], "commissionPct": f(cc["commission_pct"]), "months": cc["months"] or s["months"], "holdDays": s["hold_days"]},
                "balance": R.balance(c, call_center_id=cc["id"]), "agents": agents,
                "businesses": [{k: v for k, v in b.items() if k != "id"} for b in businesses],
                "payouts": [{k: v for k, v in p.items() if k not in ("note",)} for p in R.payouts(c, "po.call_center_id = :c", {"c": cc["id"]})]}


# ---------------------------------------------------------------- super admin: program settings and overview

class SettingsIn(BaseModel):
    enabled: bool | None = None
    defaultPct: float | None = Field(default=None, ge=0, le=100)
    months: int | None = Field(default=None, ge=1, le=120)
    holdDays: int | None = Field(default=None, ge=0, le=120)


def settings_out(s: dict) -> dict:
    return {"enabled": s["enabled"], "defaultPct": f(s["default_pct"]), "months": s["months"], "holdDays": s["hold_days"]}


@router.get("/admin/referrals")
def admin_overview(_: dict = Depends(super_admin)):
    with db.engine.connect() as c:
        t = c.execute(text("""SELECT (SELECT count(*) FROM businesses WHERE referred_by IS NOT NULL) AS referred,
                                     (SELECT count(*) FROM businesses WHERE referred_by IS NOT NULL AND plan_status = 'active') AS paying,
                                     coalesce(sum(amount) FILTER (WHERE kind <> 'reversed'), 0) AS earned,
                                     coalesce(sum(amount) FILTER (WHERE payout_id IS NULL AND payable_after <= now()), 0) AS owed,
                                     coalesce(sum(amount) FILTER (WHERE payout_id IS NULL AND payable_after > now()), 0) AS held,
                                     coalesce(sum(amount) FILTER (WHERE payout_id IS NOT NULL), 0) AS paid
                              FROM referral_commissions WHERE NOT void""")).mappings().one()
        return {"settings": settings_out(R.settings(c)),
                "totals": {k: (f(money(v)) if k not in ("referred", "paying") else v) for k, v in t.items()}}


@router.post("/admin/referrals/settings")
def admin_settings(body: SettingsIn, user: dict = Depends(super_admin)):
    with db.engine.begin() as c:
        c.execute(text("INSERT INTO referral_settings (id) VALUES (1) ON CONFLICT DO NOTHING"))
        c.execute(text("""UPDATE referral_settings SET enabled = coalesce(:e, enabled), default_pct = coalesce(:p, default_pct),
                          months = coalesce(:m, months), hold_days = coalesce(:h, hold_days), updated_at = now() WHERE id = 1"""),
                  {"e": body.enabled, "p": body.defaultPct, "m": body.months, "h": body.holdDays})
        log(c, None, user["id"], "referrals.settings", None, **body.model_dump(exclude_none=True))
    return admin_overview(user)


# ---------------------------------------------------------------- super admin: referrers (users and agents)

@router.get("/admin/referrers")
def admin_referrers(q: str = "", kind: Literal["all", "user", "agent"] = "all", _: dict = Depends(super_admin)):
    """Users and agents. Users who never opened Refer and earn are listed too (no code yet), so their percent can be set in advance."""
    like = f"%{q.strip().lower()}%"
    with db.engine.begin() as c:
        s = R.settings(c)
        out = []
        if kind in ("all", "agent"):
            for r in c.execute(text("""SELECT r.*, cc.name AS center_name FROM referrers r JOIN call_centers cc ON cc.id = r.call_center_id
                                       WHERE lower(coalesce(r.name,'') || ' ' || coalesce(r.email,'') || ' ' || r.code || ' ' || cc.name) LIKE :q
                                       ORDER BY cc.name, r.name LIMIT 300"""), {"q": like}).mappings():
                out.append({**referrer_out(c, dict(r), s), "callCenter": r["center_name"], "business": None})
        if kind in ("all", "user"):
            for u in c.execute(text("""SELECT u.id AS uid, u.email AS uemail, u.name AS uname, b.name AS business, r.* FROM users u
                                       LEFT JOIN businesses b ON b.id = u.business_id LEFT JOIN referrers r ON r.user_id = u.id
                                       WHERE u.role <> 'super_admin' AND lower(u.email || ' ' || coalesce(u.name,'') || ' ' || coalesce(b.name,'') || ' ' || coalesce(r.code,'')) LIKE :q
                                       ORDER BY (r.id IS NULL), u.created_at DESC LIMIT 300"""), {"q": like}).mappings():
                if u["id"]:
                    out.append({**referrer_out(c, dict(u), s), "callCenter": None, "business": u["business"]})
                else:
                    out.append({"id": None, "code": None, "kind": "user", "userId": str(u["uid"]), "name": u["uname"], "email": u["uemail"],
                                "business": u["business"], "callCenter": None, "commissionPct": None, "months": None, "active": True,
                                "effective": {"pct": f(s["default_pct"]), "months": s["months"], "source": "default"}, "referred": 0, "paying": 0, "earned": 0})
        return {"referrers": out}


class ReferrerIn(BaseModel):
    commissionPct: float | None = Field(default=None, ge=0, le=100)
    months: int | None = Field(default=None, ge=1, le=120)
    clearPct: bool = False          # true = go back to the call center's / default percent
    clearMonths: bool = False
    active: bool | None = None
    name: str | None = Field(default=None, max_length=120)
    email: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    payoutDetails: str | None = Field(default=None, max_length=1000)


def _update_referrer(c, rid, body: ReferrerIn, admin_id) -> dict:
    c.execute(text("""UPDATE referrers SET
                        commission_pct = CASE WHEN :cp THEN NULL ELSE coalesce(:p, commission_pct) END,
                        months = CASE WHEN :cm THEN NULL ELSE coalesce(:m, months) END,
                        active = coalesce(:a, active), name = coalesce(:n, name), email = coalesce(:e, email), phone = coalesce(:ph, phone),
                        payout_details = coalesce(:pd, payout_details) WHERE id = :i"""),
              {"cp": body.clearPct, "p": body.commissionPct, "cm": body.clearMonths, "m": body.months, "a": body.active, "n": body.name,
               "e": body.email, "ph": body.phone, "pd": body.payoutDetails, "i": rid})
    log(c, None, admin_id, "referrals.referrer_updated", rid, **body.model_dump(exclude_none=True))
    return referrer_out(c, dict(c.execute(text("SELECT * FROM referrers WHERE id = :i"), {"i": rid}).mappings().one()))


@router.post("/admin/referrers/{rid}")
def admin_update_referrer(rid: str, body: ReferrerIn, user: dict = Depends(super_admin)):
    with db.engine.begin() as c:
        if not c.execute(text("SELECT 1 FROM referrers WHERE id = :i"), {"i": uid(rid)}).first():
            raise HTTPException(status_code=404, detail="not_found")
        return _update_referrer(c, uid(rid), body, user["id"])


@router.post("/admin/users/{user_id}/referral")
def admin_user_referral(user_id: str, body: ReferrerIn, user: dict = Depends(super_admin)):
    """Set one user's percent or months. Makes their code if they don't have one yet."""
    with db.engine.begin() as c:
        u = c.execute(text("SELECT * FROM users WHERE id = :u AND role <> 'super_admin'"), {"u": uid(user_id)}).mappings().first()
        if not u:
            raise HTTPException(status_code=404, detail="not_found")
        r = R.for_user(c, dict(u))
        return _update_referrer(c, r["id"], body, user["id"])


# ---------------------------------------------------------------- super admin: call centers

class CenterIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    contactName: str | None = Field(default=None, max_length=120)
    email: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    country: str | None = Field(default=None, max_length=2)
    commissionPct: float | None = Field(default=None, ge=0, le=100)
    months: int | None = Field(default=None, ge=1, le=120)
    clearMonths: bool = False
    payoutDetails: str | None = Field(default=None, max_length=1000)
    notes: str | None = Field(default=None, max_length=2000)
    active: bool | None = None


def center_out(c, cc: dict, s: dict | None = None) -> dict:
    s = s or R.settings(c)
    st = c.execute(text("""SELECT (SELECT count(*) FROM referrers WHERE call_center_id = :c) AS agents,
                                  (SELECT count(*) FROM businesses b JOIN referrers r ON r.id = b.referred_by WHERE r.call_center_id = :c) AS referred,
                                  (SELECT count(*) FROM businesses b JOIN referrers r ON r.id = b.referred_by WHERE r.call_center_id = :c AND b.plan_status = 'active') AS paying"""),
                   {"c": cc["id"]}).mappings().one()
    from app import config
    return {"id": str(cc["id"]), "name": cc["name"], "contactName": cc["contact_name"], "email": cc["email"], "phone": cc["phone"],
            "country": cc["country"], "commissionPct": f(cc["commission_pct"]), "months": cc["months"], "effectiveMonths": cc["months"] or s["months"],
            "payoutDetails": cc["payout_details"], "notes": cc["notes"], "active": cc["active"], "createdAt": iso(cc["created_at"]),
            "portalUrl": f"{config.SITE_URL.rstrip('/')}/p/{cc['portal_token']}", "agents": st["agents"], "referred": st["referred"],
            "paying": st["paying"], "balance": R.balance(c, call_center_id=cc["id"])}


@router.get("/admin/call-centers")
def admin_centers(_: dict = Depends(super_admin)):
    with db.engine.connect() as c:
        s = R.settings(c)
        return {"callCenters": [center_out(c, dict(x), s) for x in c.execute(text("SELECT * FROM call_centers ORDER BY active DESC, name")).mappings()]}


@router.post("/admin/call-centers")
def admin_create_center(body: CenterIn, user: dict = Depends(super_admin)):
    if not body.name or body.commissionPct is None:
        raise HTTPException(status_code=422, detail="name_and_pct_required")
    with db.engine.begin() as c:
        cc = c.execute(text("""INSERT INTO call_centers (name, contact_name, email, phone, country, commission_pct, months, payout_details, notes, portal_token)
                               VALUES (:n, :cn, :e, :p, :co, :pct, :m, :pd, :no, :t) RETURNING *"""),
                       {"n": body.name.strip(), "cn": body.contactName, "e": body.email, "p": body.phone, "co": body.country, "pct": body.commissionPct,
                        "m": body.months, "pd": body.payoutDetails, "no": body.notes, "t": secrets.token_urlsafe(18)}).mappings().one()
        log(c, None, user["id"], "referrals.call_center_created", cc["id"], name=cc["name"], pct=body.commissionPct)
        return center_out(c, dict(cc))


def _center(c, cid: str) -> dict:
    cc = c.execute(text("SELECT * FROM call_centers WHERE id = :c"), {"c": uid(cid)}).mappings().first()
    if not cc:
        raise HTTPException(status_code=404, detail="not_found")
    return dict(cc)


@router.get("/admin/call-centers/{cid}")
def admin_center(cid: str, _: dict = Depends(super_admin)):
    with db.engine.connect() as c:
        cc = _center(c, cid)
        s = R.settings(c)
        return {"callCenter": center_out(c, cc, s),
                "agents": [referrer_out(c, dict(a), s) for a in c.execute(text("SELECT * FROM referrers WHERE call_center_id = :c ORDER BY active DESC, name"), {"c": cc["id"]}).mappings()],
                "businesses": R.referred_businesses(c, "r.call_center_id = :c", {"c": cc["id"]}),
                "commissions": R.commissions(c, "rc.call_center_id = :c", {"c": cc["id"]}),
                "payouts": R.payouts(c, "po.call_center_id = :c", {"c": cc["id"]})}


@router.post("/admin/call-centers/{cid}")
def admin_update_center(cid: str, body: CenterIn, user: dict = Depends(super_admin)):
    with db.engine.begin() as c:
        cc = _center(c, cid)
        c.execute(text("""UPDATE call_centers SET name = coalesce(:n, name), contact_name = coalesce(:cn, contact_name), email = coalesce(:e, email),
                            phone = coalesce(:p, phone), country = coalesce(:co, country), commission_pct = coalesce(:pct, commission_pct),
                            months = CASE WHEN :cm THEN NULL ELSE coalesce(:m, months) END, payout_details = coalesce(:pd, payout_details),
                            notes = coalesce(:no, notes), active = coalesce(:a, active) WHERE id = :i"""),
                  {"n": body.name, "cn": body.contactName, "e": body.email, "p": body.phone, "co": body.country, "pct": body.commissionPct,
                   "cm": body.clearMonths, "m": body.months, "pd": body.payoutDetails, "no": body.notes, "a": body.active, "i": cc["id"]})
        log(c, None, user["id"], "referrals.call_center_updated", cc["id"], **body.model_dump(exclude_none=True))
        return center_out(c, _center(c, cid))


@router.post("/admin/call-centers/{cid}/portal-link")
def admin_rotate_portal(cid: str, user: dict = Depends(super_admin)):
    with db.engine.begin() as c:
        cc = _center(c, cid)
        c.execute(text("UPDATE call_centers SET portal_token = :t WHERE id = :i"), {"t": secrets.token_urlsafe(18), "i": cc["id"]})
        log(c, None, user["id"], "referrals.portal_rotated", cc["id"])
        return center_out(c, _center(c, cid))


class AgentIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    code: str | None = Field(default=None, max_length=12)       # optional custom code, e.g. ALI2026
    commissionPct: float | None = Field(default=None, ge=0, le=100)
    months: int | None = Field(default=None, ge=1, le=120)


@router.post("/admin/call-centers/{cid}/agents")
def admin_add_agent(cid: str, body: AgentIn, user: dict = Depends(super_admin)):
    with db.engine.begin() as c:
        cc = _center(c, cid)
        code = R.clean_code(body.code)
        if code and (len(code) < 4 or c.execute(text("SELECT 1 FROM referrers WHERE code = :c"), {"c": code}).first()):
            raise HTTPException(status_code=409, detail="code_taken")
        a = c.execute(text("""INSERT INTO referrers (code, kind, call_center_id, name, email, phone, commission_pct, months)
                              VALUES (:code, 'agent', :c, :n, :e, :p, :pct, :m) RETURNING *"""),
                      {"code": code or R.new_code(c), "c": cc["id"], "n": body.name.strip(), "e": body.email, "p": body.phone,
                       "pct": body.commissionPct, "m": body.months}).mappings().one()
        log(c, None, user["id"], "referrals.agent_added", a["id"], call_center=cc["name"])
        return referrer_out(c, dict(a))


# ---------------------------------------------------------------- super admin: companies, commissions, payouts

class AssignIn(BaseModel):
    code: str | None = Field(default=None, max_length=20)     # empty = remove the referrer


@router.post("/admin/businesses/{bid}/referrer")
def admin_assign(bid: str, body: AssignIn, user: dict = Depends(super_admin)):
    """For a call center that signed a company up by phone, or to fix a missing link. Past commission lines are kept."""
    with db.engine.begin() as c:
        b = c.execute(text("SELECT id, referred_by FROM businesses WHERE id = :b"), {"b": uid(bid)}).mappings().first()
        if not b:
            raise HTTPException(status_code=404, detail="not_found")
        if not R.clean_code(body.code):
            c.execute(text("UPDATE businesses SET referred_by = NULL, referred_at = NULL WHERE id = :b"), {"b": b["id"]})
            log(c, b["id"], user["id"], "referrals.referrer_removed", b["id"])
            return {"referrer": None}
        r = R.find_active(c, body.code)
        if not r:
            raise HTTPException(status_code=422, detail="bad_referral_code")
        own = c.execute(text("SELECT 1 FROM users WHERE id = :u AND business_id = :b"), {"u": r["user_id"], "b": b["id"]}).first() if r["user_id"] else None
        if own:
            raise HTTPException(status_code=422, detail="own_referral_code")
        c.execute(text("UPDATE businesses SET referred_by = :r, referred_at = coalesce(referred_at, now()) WHERE id = :b"), {"r": r["id"], "b": b["id"]})
        log(c, b["id"], user["id"], "referrals.referrer_set", b["id"], code=r["code"])
        return {"referrer": {"id": str(r["id"]), "code": r["code"], "name": r["name"]}}


@router.get("/admin/commissions")
def admin_commissions(status: Literal["all", "available", "held", "paid", "void"] = "all", _: dict = Depends(super_admin)):
    where = {"all": "true", "available": "NOT rc.void AND rc.payout_id IS NULL AND rc.payable_after <= now()",
             "held": "NOT rc.void AND rc.payout_id IS NULL AND rc.payable_after > now()", "paid": "rc.payout_id IS NOT NULL",
             "void": "rc.void"}[status]
    with db.engine.connect() as c:
        return {"commissions": R.commissions(c, where, {}, 500)}


class ManualIn(BaseModel):
    businessId: str
    amount: float = Field(ge=-100000, le=100000)
    note: str = Field(min_length=2, max_length=300)


@router.post("/admin/commissions")
def admin_manual(body: ManualIn, user: dict = Depends(super_admin)):
    """A bonus or correction for the company's referrer. Payable straight away."""
    if body.amount == 0:
        raise HTTPException(status_code=422, detail="amount_required")
    with db.engine.begin() as c:
        b = c.execute(text("SELECT id, referred_by FROM businesses WHERE id = :b"), {"b": uid(body.businessId)}).mappings().first()
        if not b or not b["referred_by"]:
            raise HTTPException(status_code=409, detail="not_referred")
        ref = c.execute(text("SELECT * FROM referrers WHERE id = :r"), {"r": b["referred_by"]}).mappings().one()
        row = c.execute(text("""INSERT INTO referral_commissions (referrer_id, call_center_id, business_id, source, kind, base_amount, pct, amount, note,
                                    earned_at, payable_after)
                                VALUES (:r, :cc, :b, :s, 'manual', 0, 0, :a, :n, now(), now()) RETURNING id"""),
                        {"r": ref["id"], "cc": ref["call_center_id"], "b": b["id"], "s": f"manual:{uuid.uuid4()}", "a": money(body.amount),
                         "n": body.note.strip()}).first()
        log(c, b["id"], user["id"], "referrals.manual", row[0], amount=body.amount, note=body.note)
        return {"commissions": R.commissions(c, "rc.id = :i", {"i": row[0]})}


@router.post("/admin/commissions/{cid}/void")
def admin_void(cid: str, user: dict = Depends(super_admin)):
    with db.engine.begin() as c:
        n = c.execute(text("UPDATE referral_commissions SET void = true WHERE id = :i AND payout_id IS NULL AND NOT void"), {"i": uid(cid)}).rowcount
        if not n:
            raise HTTPException(status_code=409, detail="cannot_void")
        log(c, None, user["id"], "referrals.void", uid(cid))
        return {"commissions": R.commissions(c, "rc.id = :i", {"i": uid(cid)})}


@router.get("/admin/payouts")
def admin_payouts(_: dict = Depends(super_admin)):
    """What is owed per payee (user referrers and call centers), and the payout history."""
    with db.engine.connect() as c:
        owed = c.execute(text("""SELECT coalesce(cc.id::text, 'r:' || r.id::text) AS key, cc.id AS center_id, cc.name AS center_name, cc.payout_details AS center_details,
                                        r.id AS referrer_id, coalesce(r.name, r.email, r.code) AS referrer_name, r.payout_details AS referrer_details,
                                        rc.currency,
                                        sum(rc.amount) FILTER (WHERE rc.payable_after <= now()) AS available,
                                        sum(rc.amount) FILTER (WHERE rc.payable_after > now()) AS held
                                 FROM referral_commissions rc JOIN referrers r ON r.id = rc.referrer_id LEFT JOIN call_centers cc ON cc.id = rc.call_center_id
                                 WHERE NOT rc.void AND rc.payout_id IS NULL
                                 GROUP BY 1, cc.id, cc.name, cc.payout_details, CASE WHEN cc.id IS NULL THEN r.id END, rc.currency,
                                          r.id, r.name, r.email, r.code, r.payout_details""")).mappings().all()
        payees: dict[str, dict] = {}
        for o in owed:
            k = o["key"]
            p = payees.setdefault(k, {"callCenterId": str(o["center_id"]) if o["center_id"] else None,
                                      "referrerId": None if o["center_id"] else str(o["referrer_id"]),
                                      "name": o["center_name"] or o["referrer_name"], "kind": "call_center" if o["center_id"] else "user",
                                      "payoutDetails": o["center_details"] if o["center_id"] else o["referrer_details"],
                                      "currency": o["currency"], "available": 0.0, "held": 0.0})
            p["available"] = f(money(p["available"] + float(o["available"] or 0)))
            p["held"] = f(money(p["held"] + float(o["held"] or 0)))
        return {"owed": sorted(payees.values(), key=lambda p: -p["available"]), "payouts": R.payouts(c, "true", {})}


class PayoutIn(BaseModel):
    referrerId: str | None = None
    callCenterId: str | None = None
    method: Literal["bank_transfer", "paypal", "wise", "cash", "other"] = "bank_transfer"
    reference: str | None = Field(default=None, max_length=120)
    note: str | None = Field(default=None, max_length=300)


@router.post("/admin/payouts")
def admin_pay(body: PayoutIn, user: dict = Depends(super_admin)):
    if bool(body.referrerId) == bool(body.callCenterId):
        raise HTTPException(status_code=422, detail="one_payee")
    with db.engine.begin() as c:
        if body.referrerId:
            r = c.execute(text("SELECT kind FROM referrers WHERE id = :i"), {"i": uid(body.referrerId)}).first()
            if not r or r[0] != "user":
                raise HTTPException(status_code=422, detail="agents_are_paid_through_their_call_center")
        po = R.pay_out(c, user["id"], referrer_id=uid(body.referrerId) if body.referrerId else None,
                       call_center_id=uid(body.callCenterId) if body.callCenterId else None, method=body.method,
                       reference=(body.reference or "").strip() or None, note=(body.note or "").strip() or None)
        log(c, None, user["id"], "referrals.payout", po["id"], amount=str(po["amount"]))
        return {"payout": R.payouts(c, "po.id = :i", {"i": po["id"]})[0]}
