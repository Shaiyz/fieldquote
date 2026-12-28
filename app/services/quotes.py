"""Loading a quote with its options, add-ons and totals, and turning an AI draft into priced lines."""
import json
from datetime import date, timedelta

from fastapi import HTTPException
from sqlalchemy import text

from app import config, db
from app.services import ai, pricing
from app.util import f, iso, number


def load(qid: str, business_id=None, token: str | None = None) -> dict:
    q = db.row("SELECT * FROM quotes WHERE id = :i AND business_id = :b", i=qid, b=business_id) if business_id else \
        db.row("SELECT * FROM quotes WHERE public_token = :t", t=token)
    if not q:
        raise HTTPException(status_code=404, detail="not_found")
    q["options"] = db.rows("SELECT * FROM quote_options WHERE quote_id = :q ORDER BY sort, name", q=q["id"])
    lines = db.rows("SELECT * FROM quote_lines WHERE quote_id = :q ORDER BY sort, name", q=q["id"])
    for o in q["options"]:
        o["lines"] = [ln for ln in lines if ln["option_id"] == o["id"]]
    q["addons"] = [ln for ln in lines if ln["is_addon"]]
    q["client"] = db.row("SELECT * FROM clients WHERE id = :c", c=q["client_id"]) if q["client_id"] else None
    q["files"] = db.rows("SELECT id, kind, mime, created_at FROM quote_files WHERE quote_id = :q ORDER BY created_at", q=q["id"])
    return q


def chosen_lines(q: dict, option_id=None, addon_ids=None) -> list[dict]:
    """Lines the client is buying: one option plus the add-ons picked (addon_selected when not given)."""
    oid = str(option_id or q["selected_option_id"] or (q["options"][0]["id"] if q["options"] else ""))
    opt = next((o for o in q["options"] if str(o["id"]) == oid), None)
    if not opt:
        return []
    picks = set(map(str, addon_ids)) if addon_ids is not None else {str(a["id"]) for a in q["addons"] if a["addon_selected"]}
    return opt["lines"] + [a for a in q["addons"] if str(a["id"]) in picks]


def line_out(ln: dict, internal: bool) -> dict:
    out = {"id": str(ln["id"]), "kind": ln["kind"], "name": ln["name"], "description": ln["description"], "qty": f(ln["qty"]),
           "unit": ln["unit"], "unitPrice": f(ln["unit_price"]), "total": float(pricing.line_total(ln)), "taxable": ln["taxable"],
           "isAddon": ln["is_addon"], "addonSelected": ln["addon_selected"]}
    if internal:
        out.update({"unitCost": f(ln["unit_cost"]), "priceItemId": str(ln["price_item_id"]) if ln["price_item_id"] else None,
                    "needsPrice": ln["needs_price"], "optionId": str(ln["option_id"]) if ln["option_id"] else None,
                    "measurementId": ln.get("measurement_id")})
    return out


def out(q: dict, internal: bool = True) -> dict:
    """internal = the contractor's view (costs and margins). The client page never gets costs."""
    picked = [a for a in q["addons"] if a["addon_selected"]]
    options = []
    for o in q["options"]:
        t = pricing.totals(o["lines"] + picked, q["tax_rate"], q["deposit_pct"])
        if not internal:
            t = {k: v for k, v in t.items() if k not in ("cost", "profit", "marginPct")}
        options.append({"id": str(o["id"]), "tier": o["tier"], "name": o["name"], "description": o["description"], "recommended": o["recommended"],
                        "lines": [line_out(ln, internal) for ln in o["lines"]], "totals": t})
    c = q["client"]
    res = {"id": str(q["id"]), "number": number("Q", q["number"]), "title": q["title"], "scope": q["scope"], "status": q["status"],
           "currency": q["currency"], "taxRate": f(q["tax_rate"]), "depositPct": f(q["deposit_pct"]), "validUntil": iso(q["valid_until"]),
           "selectedOptionId": str(q["selected_option_id"]) if q["selected_option_id"] else None,
           "options": options, "addons": [line_out(a, internal) for a in q["addons"]],
           "client": {"id": str(c["id"]), "name": c["name"], "email": c["email"], "phone": c["phone"], "address": c["address"]} if c else None,
           "approvedAt": iso(q["approved_at"]), "declinedAt": iso(q["declined_at"]), "sentAt": iso(q["sent_at"]),
           "viewedAt": iso(q["viewed_at"]), "createdAt": iso(q["created_at"])}
    if internal:
        lines_all = [ln for o in q["options"] for ln in o["lines"]] + q["addons"]
        ms = [{**m, "lineIds": [str(ln["id"]) for ln in lines_all if ln.get("measurement_id") == m["id"]]} for m in (q.get("measurements") or [])]
        res.update({"measurements": ms, "unconfirmed": sum(1 for m in ms if not m.get("confirmed")), "followupsPaused": q["followups_paused"]})
        res.update({"source": q["source"], "transcript": q["transcript"], "aiNotes": q["ai_notes"], "publicUrl": public_url(q),
                    "unpriced": sum(1 for o in q["options"] for ln in o["lines"] if ln["needs_price"]) + sum(1 for a in q["addons"] if a["needs_price"]),
                    "files": [{"id": str(x["id"]), "kind": x["kind"]} for x in q["files"]]})
    return res


def public_url(q: dict) -> str:
    return f"{config.SITE_URL}/q/{q['public_token']}"


def new_quote(c, business: dict, user_id, source: str, title: str = "New quote", client_id=None) -> dict:
    from app.security import new_token
    n = db.next_number(c, business["id"], "quote")
    return c.execute(text("""INSERT INTO quotes (business_id, number, client_id, title, source, currency, tax_rate, deposit_pct,
                                 valid_until, public_token, created_by)
                             VALUES (:b, :n, :c, :t, :s, :cur, :tax, :dep, :v, :tok, :u) RETURNING *"""),
                     {"b": business["id"], "n": n, "c": client_id, "t": title, "s": source, "cur": business["currency"],
                      "tax": business["tax_rate"], "dep": business["deposit_pct"],
                      "v": date.today() + timedelta(days=business["quote_valid_days"]), "tok": new_token(18), "u": user_id}).mappings().one()


def add_option(c, quote_id, tier: str, name: str, description: str = "", sort: int = 0):
    return c.execute(text("INSERT INTO quote_options (quote_id, tier, name, description, sort) VALUES (:q, :t, :n, :d, :s) RETURNING id"),
                     {"q": quote_id, "t": tier, "n": name, "d": description, "s": sort}).scalar_one()


def insert_line(c, quote_id, option_id, ln: dict, sort: int, is_addon: bool = False):
    c.execute(text("""INSERT INTO quote_lines (quote_id, option_id, price_item_id, kind, name, description, qty, unit, unit_cost,
                          unit_price, taxable, is_addon, needs_price, sort, measurement_id)
                      VALUES (:q, :o, :pi, :k, :n, :d, :qty, :u, :cost, :p, :tax, :add, :np, :s, :mid)"""),
              {"q": quote_id, "o": None if is_addon else option_id, "pi": ln.get("price_item_id"), "k": ln["kind"], "n": ln["name"][:200],
               "d": ln.get("description"), "qty": ln["qty"], "u": ln["unit"][:20], "cost": ln["unit_cost"], "p": ln["unit_price"],
               "tax": ln["taxable"], "add": is_addon, "np": ln.get("needs_price", False), "s": sort, "mid": ln.get("measurement_id")})


def price_line(raw: dict, book: dict[str, dict], book_list: list[dict], business: dict) -> dict:
    """Price one drafted line from the price book. The model's id must be one of ours; else try a close name match."""
    item = book.get(str(raw.get("price_item_id") or "")) or ai.match(raw.get("name", ""), book_list)
    qty = max(0.0, float(raw.get("qty") or 1))
    return {**_price_line(raw, item, qty, business), "measurement_id": raw.get("measurement_id")}


def _price_line(raw: dict, item: dict | None, qty: float, business: dict) -> dict:
    margin = business["default_margin_pct"]
    if item:
        return {"price_item_id": item["id"], "kind": item["kind"], "name": item["name"], "description": raw.get("note"), "qty": qty,
                "unit": item["unit"], "unit_cost": item["unit_cost"],
                "unit_price": pricing.sell_price(item["unit_cost"], item["unit_price"], margin), "taxable": item["taxable"], "needs_price": False}
    kind = raw.get("kind") if raw.get("kind") in ("material", "labor", "equipment", "fee") else "material"
    if kind == "labor":
        rate = business["labor_rate"]
        return {"price_item_id": None, "kind": "labor", "name": raw.get("name") or "Labor", "description": raw.get("note"), "qty": qty,
                "unit": "hr", "unit_cost": 0, "unit_price": rate, "taxable": False, "needs_price": False}
    est = raw.get("estimated_unit_price")
    price = pricing.sell_price(0, est if est is not None else 0, margin)
    cost = round(float(price) / (1 + float(margin) / 100), 2)
    return {"price_item_id": None, "kind": kind, "name": raw.get("name") or "Item", "description": raw.get("note"), "qty": qty,
            "unit": raw.get("unit") or "ea", "unit_cost": cost, "unit_price": price, "taxable": True, "needs_price": True}


def apply_draft(c, q: dict, d: dict, business: dict, book_list: list[dict]) -> None:
    book = {str(b["id"]): b for b in book_list}
    c.execute(text("DELETE FROM quote_options WHERE quote_id = :q"), {"q": q["id"]})
    c.execute(text("DELETE FROM quote_lines WHERE quote_id = :q"), {"q": q["id"]})
    ms, ids = [], set()
    for m in (d.get("measurements") or [])[:30]:
        try:
            v = float(m.get("value"))
        except (TypeError, ValueError):
            continue
        if v < 0 or not str(m.get("id") or "").strip() or m["id"] in ids:
            continue
        ids.add(m["id"])
        ms.append({"id": str(m["id"])[:12], "label": str(m.get("label") or "")[:80], "value": round(v, 2), "unit": str(m.get("unit") or "")[:16],
                   "basis": str(m.get("basis") or "")[:400], "confidence": m.get("confidence") if m.get("confidence") in ("low", "medium", "high") else "low",
                   "confirmed": False})
    for o in d.get("options") or []:
        for raw in o.get("lines") or []:
            if raw.get("measurement_id") not in ids:
                raw["measurement_id"] = None
    for raw in d.get("addons") or []:
        if raw.get("measurement_id") not in ids:
            raw["measurement_id"] = None
    c.execute(text("UPDATE quotes SET measurements = CAST(:m AS jsonb) WHERE id = :q"), {"m": json.dumps(ms), "q": q["id"]})
    opts = d.get("options") or [{"tier": "single", "name": "Recommended", "description": "", "lines": []}]
    order = {"good": 0, "better": 1, "best": 2, "single": 0}
    for i, o in enumerate(sorted(opts[:3], key=lambda o: order.get(o.get("tier"), 3))):
        tier = o.get("tier") if o.get("tier") in ai.TIERS else "single"
        oid = add_option(c, q["id"], tier, (o.get("name") or tier.title())[:80], (o.get("description") or "")[:600], i)
        for j, raw in enumerate((o.get("lines") or [])[:60]):
            insert_line(c, q["id"], oid, price_line(raw, book, book_list, business), j)
    for j, raw in enumerate((d.get("addons") or [])[:15]):
        insert_line(c, q["id"], None, price_line(raw, book, book_list, business), j, is_addon=True)
    c.execute(text("""UPDATE quotes SET title = :t, scope = :s, ai_notes = CAST(:n AS jsonb), updated_at = now() WHERE id = :q"""),
              {"t": (d.get("title") or q["title"])[:120], "s": (d.get("scope") or "")[:2000], "n": json.dumps((d.get("notes") or [])[:10]),
               "q": q["id"]})
