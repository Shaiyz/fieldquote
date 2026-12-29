"""Sign in / sign up with an email code. A new email gets an account; it creates its company in onboarding."""
import logging
import re
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from app import config, db, security
from app.deps import current_user
from app.services import notify

router = APIRouter(prefix="/api/v1", tags=["auth"])
log = logging.getLogger("auth")
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_hits: dict[str, list[float]] = {}


def _limited(key: str, limit: int = 5, window: float = 600) -> bool:
    import time
    t = time.time()
    hits = [h for h in _hits.get(key, []) if t - h < window]
    _hits[key] = hits + [t]
    return len(hits) >= limit


class CodeIn(BaseModel):
    email: str = Field(max_length=200)


class VerifyIn(BaseModel):
    email: str = Field(max_length=200)
    code: str = Field(max_length=10)
    name: str | None = Field(default=None, max_length=120)


@router.post("/auth/request-code")
def request_code(body: CodeIn, request: Request):
    email = body.email.strip().lower()
    if not EMAIL.match(email):
        raise HTTPException(status_code=422, detail="bad_email")
    if _limited("code:" + email) or _limited("ip:" + (request.client.host if request.client else "?"), 20):
        raise HTTPException(status_code=429, detail="too_many")
    code = security.issue_code(email)
    notify.email(None, email, "login_code", f"Your {config.PRODUCT_NAME} code: {code}",
                 f"<p>Your sign-in code is <b style='font-size:22px'>{code}</b>. It expires in 10 minutes.</p>")
    out = {"sent": True}
    if config.DEV_SHOW_CODES:
        log.warning("DEV sign-in code for %s: %s", email, code)
        out["devCode"] = code
    return out


@router.post("/auth/verify")
def verify(body: VerifyIn, response: Response):
    email = body.email.strip().lower()
    if not security.check_code(email, body.code):
        raise HTTPException(status_code=401, detail="bad_code")
    u = db.row("SELECT * FROM users WHERE email = :e", e=email)
    if not u:
        u = db.write_row("INSERT INTO users (email, name, role) VALUES (:e, :n, 'owner') RETURNING *", e=email, n=(body.name or "").strip() or None)
    return _sign_in(u, response)


def _sign_in(u: dict, response: Response) -> dict:
    token = security.create_session(u["id"])
    response.set_cookie(security.SESSION_COOKIE, token, httponly=True, samesite="lax", secure=config.APP_ENV == "production",
                        max_age=int(timedelta(days=config.SESSION_DAYS).total_seconds()), path="/")
    return {"user": user_out(u), "next": "/dashboard" if u["business_id"] or u["role"] == "super_admin" else "/onboarding"}


@router.get("/auth/dev")
def dev_options():
    """Tells the login page whether to show the dev admin button."""
    return {"adminLogin": config.DEV_ADMIN_LOGIN, "adminEmail": config.DEV_ADMIN_EMAIL if config.DEV_ADMIN_LOGIN else None}


@router.post("/auth/dev-admin")
def dev_admin(response: Response):
    """Dev only (DEV_ADMIN_LOGIN=1, never in production): sign in as the super admin without an email code."""
    if not config.DEV_ADMIN_LOGIN:
        raise HTTPException(status_code=404, detail="not_found")
    u = db.write_row("""INSERT INTO users (email, name, role) VALUES (:e, 'Dev admin', 'super_admin')
                        ON CONFLICT (email) DO UPDATE SET role = 'super_admin' RETURNING *""", e=config.DEV_ADMIN_EMAIL)
    log.warning("DEV admin sign-in as %s", u["email"])
    return _sign_in(u, response)


@router.post("/auth/logout")
def logout(request: Request, response: Response):
    security.end_session(request.cookies.get(security.SESSION_COOKIE))
    response.delete_cookie(security.SESSION_COOKIE, path="/")
    return {"ok": True}


def user_out(u: dict) -> dict:
    return {"id": str(u["id"]), "email": u["email"], "name": u["name"], "role": u["role"],
            "businessId": str(u["business_id"]) if u["business_id"] else None}


@router.get("/me")
def me(user: dict = Depends(current_user)):
    from app.routes.business import business_out
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"]) if user["business_id"] else None
    return {"user": user_out(user), "business": business_out(b) if b else None}
