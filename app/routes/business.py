"""Company onboarding and settings, team members. Trades: HVAC, plumbing, electrical, roofing, remodeling."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text

from app import config, db
from app.deps import current_user, member, owner
from app.services import notify, referrals, seed_book
from app.util import f, iso, log

router = APIRouter(prefix="/api/v1", tags=["business"])
TRADES = ("hvac", "plumbing", "electrical", "roofing", "remodeling", "other")
COUNTRY_DEFAULTS = {"US": ("USD", "en", 0), "CA": ("CAD", "en", 5), "SA": ("SAR", "ar", 15), "AE": ("AED", "en", 5)}
TIMEZONES = {"US": "America/New_York", "CA": "America/Toronto", "SA": "Asia/Riyadh", "AE": "Asia/Dubai"}
PLAN_SEATS = {"trial": 3, "solo": 1, "team": 5, "business": 15}


def business_out(b: dict) -> dict:
    from app.routes.billing import subscription_state
    return {"id": str(b["id"]), "name": b["name"], "trade": b["trade"], "country": b["country"], "currency": b["currency"],
            "locale": b["locale"], "taxRate": f(b["tax_rate"]), "defaultMarginPct": f(b["default_margin_pct"]),
            "laborRate": f(b["labor_rate"]), "depositPct": f(b["deposit_pct"]), "quoteValidDays": b["quote_valid_days"],
            "phone": b["phone"], "email": b["email"], "address": b["address"], "licenseNo": b["license_no"], "terms": b["terms"],
            "bankDetails": b["bank_details"], "paymentProvider": b["payment_provider"],
            "stripeConnected": bool(b["stripe_account_id"]), "stripeChargesEnabled": b["stripe_charges_enabled"],
            "tapConnected": bool(b["tap_merchant_id"]), "subscription": subscription_state(b),
            "timezone": b["timezone"], "followupsEnabled": b["followups_enabled"], "followupChannels": list(b["followup_channels"] or []),
            "quoteFollowupDays": list(b["quote_followup_days"] or []), "invoiceReminderDays": list(b["invoice_reminder_days"] or [])}


class OnboardIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    trade: Literal["hvac", "plumbing", "electrical", "roofing", "remodeling", "other"]
    country: Literal["US", "CA", "SA", "AE"] = "US"
    phone: str | None = Field(default=None, max_length=40)
    ownerName: str | None = Field(default=None, max_length=120)
    starterPriceBook: bool = True
    referralCode: str | None = Field(default=None, max_length=20)


@router.post("/onboarding")
def onboard(body: OnboardIn, user: dict = Depends(current_user)):
    if user["business_id"]:
        raise HTTPException(status_code=409, detail="already_onboarded")
    cur, loc, tax = COUNTRY_DEFAULTS[body.country]
    with db.engine.begin() as c:
        b = c.execute(text("""INSERT INTO businesses (name, trade, country, currency, locale, tax_rate, phone, email, trial_ends_at,
                                  labor_rate, timezone)
                              VALUES (:n, :t, :co, :cur, :loc, :tax, :p, :e, now() + make_interval(days => :d), :lr, :tz) RETURNING *"""),
                      {"n": body.name.strip(), "t": body.trade, "co": body.country, "cur": cur, "loc": loc, "tax": tax,
                       "p": body.phone, "e": user["email"], "d": config.TRIAL_DAYS,
                       "lr": 350 if cur == "SAR" else 95, "tz": TIMEZONES[body.country]}).mappings().one()
        c.execute(text("UPDATE users SET business_id = :b, role = 'owner', name = coalesce(:n, name) WHERE id = :u"),
                  {"b": b["id"], "u": user["id"], "n": body.ownerName})
        if body.starterPriceBook:
            seed_book.add_starter(c, b["id"], body.trade, cur)
        ref = referrals.attach(c, b["id"], body.referralCode, user["id"])
        if ref:
            log(c, b["id"], user["id"], "business.referred", b["id"], code=ref["code"])
        log(c, b["id"], user["id"], "business.created", b["id"], trade=body.trade)
    return business_out(db.row("SELECT * FROM businesses WHERE id = :b", b=b["id"]))


class SettingsIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    trade: Literal["hvac", "plumbing", "electrical", "roofing", "remodeling", "other"] | None = None
    currency: Literal["USD", "CAD", "SAR", "AED"] | None = None
    locale: Literal["en", "ar"] | None = None
    taxRate: float | None = Field(default=None, ge=0, le=50)
    defaultMarginPct: float | None = Field(default=None, ge=0, le=500)
    laborRate: float | None = Field(default=None, ge=0, le=10000)
    depositPct: float | None = Field(default=None, ge=0, le=100)
    quoteValidDays: int | None = Field(default=None, ge=1, le=365)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=200)
    address: str | None = Field(default=None, max_length=400)
    licenseNo: str | None = Field(default=None, max_length=80)
    terms: str | None = Field(default=None, max_length=4000)
    bankDetails: str | None = Field(default=None, max_length=1000)
    timezone: str | None = Field(default=None, max_length=60)
    followupsEnabled: bool | None = None
    followupChannels: list[Literal["email", "sms", "whatsapp"]] | None = Field(default=None, max_length=3)
    quoteFollowupDays: list[int] | None = Field(default=None, max_length=6)
    invoiceReminderDays: list[int] | None = Field(default=None, max_length=6)


COLS = {"name": "name", "trade": "trade", "currency": "currency", "locale": "locale", "taxRate": "tax_rate",
        "defaultMarginPct": "default_margin_pct", "laborRate": "labor_rate", "depositPct": "deposit_pct",
        "quoteValidDays": "quote_valid_days", "phone": "phone", "email": "email", "address": "address",
        "licenseNo": "license_no", "terms": "terms", "bankDetails": "bank_details", "timezone": "timezone",
        "followupsEnabled": "followups_enabled", "followupChannels": "followup_channels", "quoteFollowupDays": "quote_followup_days",
        "invoiceReminderDays": "invoice_reminder_days"}


@router.get("/settings")
def get_settings(user: dict = Depends(member)):
    return business_out(db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"]))


@router.post("/settings")
def save_settings(body: SettingsIn, user: dict = Depends(owner)):
    data = body.model_dump(exclude_unset=True)
    if "timezone" in data:
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
        try:
            ZoneInfo(data["timezone"])
        except (ZoneInfoNotFoundError, ValueError):
            raise HTTPException(status_code=422, detail="bad_timezone") from None
    for k in ("quoteFollowupDays", "invoiceReminderDays"):
        if k in data:
            data[k] = sorted({d for d in data[k] if 0 <= d <= 90})
    changes = {COLS[k]: v for k, v in data.items()}
    if changes:
        sets = ", ".join(f"{col} = :{col}" for col in changes)
        with db.engine.begin() as c:
            c.execute(text(f"UPDATE businesses SET {sets} WHERE id = :b"), {**changes, "b": user["business_id"]})
            log(c, user["business_id"], user["id"], "settings.updated", None, fields=list(changes))
    return get_settings(user)


# ---------------------------------------------------------------- team

class InviteIn(BaseModel):
    email: str = Field(max_length=200)
    name: str | None = Field(default=None, max_length=120)
    role: Literal["owner", "tech"] = "tech"


@router.get("/team")
def team(user: dict = Depends(member)):
    b = db.row("SELECT plan FROM businesses WHERE id = :b", b=user["business_id"])
    people = db.rows("SELECT id, email, name, role, created_at FROM users WHERE business_id = :b ORDER BY created_at", b=user["business_id"])
    return {"members": [{"id": str(p["id"]), "email": p["email"], "name": p["name"], "role": p["role"], "since": iso(p["created_at"])} for p in people],
            "seats": PLAN_SEATS[b["plan"]]}


@router.post("/team/invite")
def invite(body: InviteIn, user: dict = Depends(owner)):
    email = body.email.strip().lower()
    b = db.row("SELECT name, plan FROM businesses WHERE id = :b", b=user["business_id"])
    used = db.row("SELECT count(*) AS n FROM users WHERE business_id = :b", b=user["business_id"])["n"]
    if used >= PLAN_SEATS[b["plan"]]:
        raise HTTPException(status_code=409, detail="seat_limit")
    existing = db.row("SELECT business_id FROM users WHERE email = :e", e=email)
    if existing and existing["business_id"]:
        raise HTTPException(status_code=409, detail="already_member")
    if existing:
        db.execute("UPDATE users SET business_id = :b, role = :r, name = coalesce(:n, name) WHERE email = :e",
                   b=user["business_id"], r=body.role, n=body.name, e=email)
    else:
        db.execute("INSERT INTO users (email, name, role, business_id) VALUES (:e, :n, :r, :b)", e=email, n=body.name, r=body.role, b=user["business_id"])
    notify.email(user["business_id"], email, "team_invite", f"You've been added to {b['name']} on {config.PRODUCT_NAME}",
                 f"<p>{b['name']} added you to their team. Sign in with this email at <a href='{config.SITE_URL}/login'>{config.SITE_URL}/login</a>.</p>")
    return team(user)


@router.post("/team/{uid_}/remove")
def remove(uid_: str, user: dict = Depends(owner)):
    from app.util import uid
    target = uid(uid_)
    if target == str(user["id"]):
        raise HTTPException(status_code=409, detail="cannot_remove_self")
    db.execute("UPDATE users SET business_id = NULL WHERE id = :u AND business_id = :b", u=target, b=user["business_id"])
    db.execute("DELETE FROM sessions WHERE user_id = :u", u=target)
    return team(user)

