"""Raw SQL helpers on SQLAlchemy Core. Every query names its business_id: tenants never see each other's rows."""
from sqlalchemy import create_engine, text

from app import config

engine = create_engine(config.DATABASE_URL, pool_pre_ping=True, future=True)


def rows(sql: str, **params) -> list[dict]:
    with engine.connect() as c:
        return [dict(r) for r in c.execute(text(sql), params).mappings().all()]


def row(sql: str, **params) -> dict | None:
    with engine.connect() as c:
        r = c.execute(text(sql), params).mappings().first()
        return dict(r) if r else None


def execute(sql: str, **params) -> int:
    with engine.begin() as c:
        return c.execute(text(sql), params).rowcount


def write_row(sql: str, **params) -> dict | None:
    """INSERT/UPDATE ... RETURNING one row, committed."""
    with engine.begin() as c:
        r = c.execute(text(sql), params).mappings().first()
        return dict(r) if r else None


def next_number(c, business_id, kind: str) -> int:
    """Per-business counters (Q-1001, J-1001, INV-1001, CO-1). Call inside a transaction."""
    r = c.execute(text("""INSERT INTO counters (business_id, kind, next) VALUES (:b, :k, 2)
                          ON CONFLICT (business_id, kind) DO UPDATE SET next = counters.next + 1
                          RETURNING next - 1"""), {"b": business_id, "k": kind}).scalar_one()
    return int(r)
