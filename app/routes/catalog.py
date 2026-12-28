"""Price book (what the AI prices from) and clients."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app import db
from app.deps import member, owner
from app.util import f, iso, uid

router = APIRouter(prefix="/api/v1", tags=["catalog"])
Kind = Literal["material", "labor", "equipment", "fee"]


def item_out(r: dict, margin: float | None = None) -> dict:
    price = r["unit_price"]
    if price is None and margin is not None:
        price = round(float(r["unit_cost"]) * (1 + margin / 100), 2)
    return {"id": str(r["id"]), "name": r["name"], "category": r["category"], "kind": r["kind"], "unit": r["unit"],
            "unitCost": f(r["unit_cost"]), "unitPrice": f(r["unit_price"]), "effectivePrice": f(price), "sku": r["sku"],
            "aliases": r["aliases"], "taxable": r["taxable"], "active": r["active"], "updatedAt": iso(r["updated_at"])}


class ItemIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: str | None = Field(default=None, max_length=80)
    kind: Kind = "material"
    unit: str = Field(default="ea", max_length=20)
    unitCost: float = Field(default=0, ge=0, le=10_000_000)
    unitPrice: float | None = Field(default=None, ge=0, le=10_000_000)
    sku: str | None = Field(default=None, max_length=60)
    aliases: list[str] = Field(default_factory=list, max_length=20)
    taxable: bool = True
    active: bool = True


@router.get("/price-book")
def price_book(user: dict = Depends(member)):
    b = db.row("SELECT default_margin_pct FROM businesses WHERE id = :b", b=user["business_id"])
    rows = db.rows("SELECT * FROM price_items WHERE business_id = :b ORDER BY category NULLS LAST, name", b=user["business_id"])
    return {"items": [item_out(r, float(b["default_margin_pct"])) for r in rows], "marginPct": f(b["default_margin_pct"])}


def _params(body: ItemIn) -> dict:
    return {"n": body.name.strip(), "c": (body.category or "").strip() or None, "k": body.kind, "u": body.unit.strip() or "ea",
            "cost": body.unitCost, "p": body.unitPrice, "s": body.sku, "a": [a.strip().lower() for a in body.aliases if a.strip()],
            "t": body.taxable, "act": body.active}


@router.post("/price-book")
def add_item(body: ItemIn, user: dict = Depends(member)):
    db.execute("""INSERT INTO price_items (business_id, name, category, kind, unit, unit_cost, unit_price, sku, aliases, taxable, active)
                  VALUES (:b, :n, :c, :k, :u, :cost, :p, :s, :a, :t, :act)""", b=user["business_id"], **_params(body))
    return price_book(user)


@router.post("/price-book/{iid}")
def update_item(iid: str, body: ItemIn, user: dict = Depends(member)):
    n = db.execute("""UPDATE price_items SET name = :n, category = :c, kind = :k, unit = :u, unit_cost = :cost, unit_price = :p,
                      sku = :s, aliases = :a, taxable = :t, active = :act, updated_at = now() WHERE id = :i AND business_id = :b""",
                   i=uid(iid), b=user["business_id"], **_params(body))
    if not n:
        raise HTTPException(status_code=404, detail="not_found")
    return price_book(user)


@router.post("/price-book/{iid}/delete")
def delete_item(iid: str, user: dict = Depends(owner)):
    db.execute("DELETE FROM price_items WHERE id = :i AND business_id = :b", i=uid(iid), b=user["business_id"])
    return price_book(user)


class ImportIn(BaseModel):
    csv: str = Field(max_length=500_000)


@router.post("/price-book/import")
def import_csv(body: ImportIn, user: dict = Depends(owner)):
    """CSV with a header: name, category, kind, unit, unit_cost, unit_price, aliases (separated by |), taxable."""
    import csv
    import io
    reader = csv.DictReader(io.StringIO(body.csv.strip()))
    added, errors = 0, []
    for i, r in enumerate(reader, start=2):
        try:
            item = ItemIn(name=r.get("name", ""), category=r.get("category") or None, kind=(r.get("kind") or "material").strip().lower(),
                          unit=r.get("unit") or "ea", unitCost=float(r.get("unit_cost") or 0),
                          unitPrice=float(r["unit_price"]) if (r.get("unit_price") or "").strip() else None,
                          aliases=[a for a in (r.get("aliases") or "").split("|") if a],
                          taxable=(r.get("taxable") or "yes").strip().lower() not in ("no", "false", "0"))
        except Exception as e:
            errors.append({"row": i, "error": str(e).splitlines()[0][:120]})
            continue
        db.execute("""INSERT INTO price_items (business_id, name, category, kind, unit, unit_cost, unit_price, sku, aliases, taxable, active)
                      VALUES (:b, :n, :c, :k, :u, :cost, :p, :s, :a, :t, :act)""", b=user["business_id"], **_params(item))
        added += 1
    return {"added": added, "errors": errors[:50], **price_book(user)}


# ---------------------------------------------------------------- clients

class ClientIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    email: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = Field(default=None, max_length=400)
    notes: str | None = Field(default=None, max_length=2000)


def client_out(r: dict) -> dict:
    return {"id": str(r["id"]), "name": r["name"], "email": r["email"], "phone": r["phone"], "address": r["address"],
            "notes": r["notes"], "createdAt": iso(r["created_at"])}


@router.get("/clients")
def clients(q: str = "", user: dict = Depends(member)):
    rows = db.rows("""SELECT * FROM clients WHERE business_id = :b AND (:q = '' OR name ILIKE :like OR phone ILIKE :like OR email ILIKE :like)
                      ORDER BY created_at DESC LIMIT 200""", b=user["business_id"], q=q.strip(), like=f"%{q.strip()}%")
    return {"clients": [client_out(r) for r in rows]}


def _clean(body: ClientIn) -> dict:
    return {"n": body.name.strip(), "e": (body.email or "").strip().lower() or None, "p": (body.phone or "").strip() or None,
            "a": (body.address or "").strip() or None, "no": body.notes}


@router.post("/clients")
def add_client(body: ClientIn, user: dict = Depends(member)):
    r = db.write_row("""INSERT INTO clients (business_id, name, email, phone, address, notes) VALUES (:b, :n, :e, :p, :a, :no)
                        RETURNING *""", b=user["business_id"], **_clean(body))
    return client_out(r)


@router.post("/clients/{cid}")
def update_client(cid: str, body: ClientIn, user: dict = Depends(member)):
    r = db.write_row("""UPDATE clients SET name = :n, email = :e, phone = :p, address = :a, notes = :no
                        WHERE id = :i AND business_id = :b RETURNING *""", i=uid(cid), b=user["business_id"], **_clean(body))
    if not r:
        raise HTTPException(status_code=404, detail="not_found")
    return client_out(r)
