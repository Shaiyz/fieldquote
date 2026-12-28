"""Sign-in with a one-time email code, then a session cookie. Tokens are stored only as sha256 hashes."""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from app import config, db

SESSION_COOKIE = "fq_session"
CODE_TTL_MIN = 10
MAX_ATTEMPTS = 5


def now() -> datetime:
    return datetime.now(timezone.utc)


def sha(v: str) -> str:
    return hashlib.sha256(v.encode()).hexdigest()


def new_token(n: int = 24) -> str:
    return secrets.token_urlsafe(n)


def issue_code(email: str) -> str:
    code = f"{secrets.randbelow(1_000_000):06d}"
    db.execute("""INSERT INTO login_codes (email, code_hash, expires_at, attempts) VALUES (:e, :h, :x, 0)
                  ON CONFLICT (email) DO UPDATE SET code_hash = :h, expires_at = :x, attempts = 0""",
               e=email, h=sha(email + ":" + code), x=now() + timedelta(minutes=CODE_TTL_MIN))
    return code


def check_code(email: str, code: str) -> bool:
    r = db.row("SELECT code_hash, expires_at, attempts FROM login_codes WHERE email = :e", e=email)
    if not r or r["expires_at"] < now() or r["attempts"] >= MAX_ATTEMPTS:
        return False
    if not hmac.compare_digest(r["code_hash"], sha(email + ":" + code.strip())):
        db.execute("UPDATE login_codes SET attempts = attempts + 1 WHERE email = :e", e=email)
        return False
    db.execute("DELETE FROM login_codes WHERE email = :e", e=email)
    return True


def create_session(user_id) -> str:
    token = new_token(32)
    db.execute("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (:h, :u, :x)",
               h=sha(token), u=user_id, x=now() + timedelta(days=config.SESSION_DAYS))
    return token


def user_for(token: str | None) -> dict | None:
    if not token:
        return None
    return db.row("""SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
                     WHERE s.token_hash = :h AND s.expires_at > now()""", h=sha(token))


def end_session(token: str | None) -> None:
    if token:
        db.execute("DELETE FROM sessions WHERE token_hash = :h", h=sha(token))
