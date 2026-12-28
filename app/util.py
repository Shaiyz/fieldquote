import json
import uuid
from datetime import date, datetime
from decimal import Decimal, ROUND_HALF_UP

from fastapi import HTTPException
from sqlalchemy import text

TWO = Decimal("0.01")


def money(v) -> Decimal:
    return Decimal(str(v or 0)).quantize(TWO, rounding=ROUND_HALF_UP)


def f(v) -> float | None:
    return None if v is None else float(v)


def iso(v) -> str | None:
    return v.isoformat() if isinstance(v, (date, datetime)) else v


def uid(v: str, what: str = "not_found") -> str:
    try:
        return str(uuid.UUID(str(v)))
    except ValueError:
        raise HTTPException(status_code=404, detail=what) from None


def log(c, business_id, user_id, action: str, ref_id=None, **details) -> None:
    c.execute(text("INSERT INTO activity (business_id, user_id, action, ref_id, details) VALUES (:b, :u, :a, :r, CAST(:d AS jsonb))"),
              {"b": business_id, "u": user_id, "a": action, "r": ref_id, "d": json.dumps(details, default=str)})


def number(prefix: str, n: int) -> str:
    return f"{prefix}-{1000 + n}"
