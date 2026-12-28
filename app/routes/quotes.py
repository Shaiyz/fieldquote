"""Quotes for the contractor: AI draft from voice/photos/notes, edit options and lines, send, PDF."""
import logging
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import text

from app import db
from app.deps import member
from app.routes.billing import require_active
from app.services import ai, notify, pdf, quotes as Q, storage
from app.util import log, uid

router = APIRouter(prefix="/api/v1", tags=["quotes"])
lg = logging.getLogger("quotes")
Kind = Literal["material", "labor", "equipment", "fee"]
Tier = Literal["good", "better", "best", "single"]


def _biz(user):
    return db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"])


def _q(qid: str, user) -> dict:
    return Q.load(uid(qid), user["business_id"])


def _editable(q: dict):
    if q["status"] in ("approved", "declined"):
        raise HTTPException(status_code=409, detail="quote_locked")


@router.get("/quotes")
def list_quotes(status: str = "", user: dict = Depends(member)):
    rows = db.rows("""SELECT q.id FROM quotes q WHERE q.business_id = :b AND (:s = '' OR q.status = :s)
                      ORDER BY q.created_at DESC LIMIT 200""", b=user["business_id"], s=status)
    out = []
    for r in rows:
        q = Q.load(r["id"], user["business_id"])
        o = Q.out(q)
        best = max((x["totals"]["total"] for x in o["options"]), default=0)
        low = min((x["totals"]["total"] for x in o["options"]), default=0)
        out.append({k: o[k] for k in ("id", "number", "title", "status", "currency", "client", "createdAt", "sentAt", "approvedAt", "unpriced")}
                   | {"low": low, "high": best, "options": len(o["options"])})
    return {"quotes": out}


@router.get("/quotes/{qid}")
def get_quote(qid: str, user: dict = Depends(member)):
    from app.services import followups
    q = _q(qid, user)
    return {**Q.out(q), "followups": followups.history("quote", q["id"]), "nextFollowUp": followups.next_due(_biz(user), q)}


@router.get("/quotes/{qid}/hints")
def quote_hints(qid: str, user: dict = Depends(member)):
    from app.services import hints
    return hints.hints(user["business_id"], _q(qid, user))


class MeasureIn(BaseModel):
    value: float = Field(ge=0, le=10_000_000)


@router.post("/quotes/{qid}/measurements/{mid}")
def confirm_measurement(qid: str, mid: str, body: MeasureIn, user: dict = Depends(member)):
    """The contractor confirms (or corrects) an AI measurement. Lines tied to it scale with the new value."""
    import json
    q = _q(qid, user)
    _editable(q)
    ms = list(q["measurements"] or [])
    m = next((x for x in ms if x["id"] == mid), None)
    if not m:
        raise HTTPException(status_code=404, detail="not_found")
    old = float(m["value"])
    with db.engine.begin() as c:
        for ln in [ln for o in q["options"] for ln in o["lines"]] + q["addons"]:
            if ln.get("measurement_id") == mid:
                qty = round(float(ln["qty"]) * body.value / old, 2) if old > 0 else body.value
                c.execute(text("UPDATE quote_lines SET qty = :n WHERE id = :l"), {"n": qty, "l": ln["id"]})
        m.update(value=round(body.value, 2), confirmed=True)
        c.execute(text("UPDATE quotes SET measurements = CAST(:m AS jsonb), updated_at = now() WHERE id = :q"), {"m": json.dumps(ms), "q": q["id"]})
        log(c, user["business_id"], user["id"], "quote.measurement_confirmed", q["id"], label=m["label"], old=old, new=body.value)
    return get_quote(qid, user)


class PauseIn(BaseModel):
    paused: bool


@router.post("/quotes/{qid}/followups")
def pause_followups(qid: str, body: PauseIn, user: dict = Depends(member)):
    q = _q(qid, user)
    db.execute("UPDATE quotes SET followups_paused = :p WHERE id = :q", p=body.paused, q=q["id"])
    return get_quote(qid, user)


class NewIn(BaseModel):
    title: str = Field(default="New quote", max_length=120)
    clientId: str | None = None


@router.post("/quotes")
def create_quote(body: NewIn, user: dict = Depends(member)):
    b = _biz(user)
    with db.engine.begin() as c:
        q = Q.new_quote(c, b, user["id"], "manual", body.title, uid(body.clientId) if body.clientId else None)
        Q.add_option(c, q["id"], "single", "Recommended")
        log(c, b["id"], user["id"], "quote.created", q["id"])
    return Q.out(Q.load(q["id"], b["id"]))


@router.post("/quotes/draft")
async def draft_quote(notes: str = Form(default="", max_length=8000), clientId: str = Form(default=""),
                      audio: UploadFile | None = File(default=None), photos: list[UploadFile] = File(default=[]),
                      user: dict = Depends(member)):
    """The field flow: a voice note and/or photos (site, sketch, parts list) and/or typed notes become a priced draft."""
    if not (notes.strip() or audio or photos):
        raise HTTPException(status_code=422, detail="nothing_to_draft")
    if not ai.configured():
        raise HTTPException(status_code=503, detail="ai_not_configured")
    b = _biz(user)
    saved = []
    if audio:
        saved.append(("audio", *await storage.save(b["id"], "audio", audio)))
    for p in photos[:6]:
        saved.append(("photo", *await storage.save(b["id"], "photo", p)))
    transcript = ""
    if audio:
        try:
            transcript = ai.transcribe(storage.path(saved[0][1]), saved[0][2])
        except Exception:
            lg.exception("transcription failed")
            raise HTTPException(status_code=502, detail="transcription_failed") from None
    text_in = "\n".join(x for x in (notes.strip(), transcript) if x)
    book = db.rows("SELECT * FROM price_items WHERE business_id = :b AND active", b=b["id"])
    try:
        d = ai.draft(text_in, [storage.path(p) for k, p, _ in saved if k == "photo"], book, b)
    except Exception:
        lg.exception("draft failed")
        raise HTTPException(status_code=502, detail="draft_failed") from None
    source = "voice" if audio else "photo" if photos else "text"
    with db.engine.begin() as c:
        client_id = uid(clientId) if clientId else None
        cl = d.get("client") or {}
        if not client_id and cl.get("name"):
            client_id = c.execute(text("""INSERT INTO clients (business_id, name, email, phone, address) VALUES (:b, :n, :e, :p, :a) RETURNING id"""),
                                  {"b": b["id"], "n": cl["name"][:160], "e": (cl.get("email") or "").lower() or None, "p": cl.get("phone"),
                                   "a": cl.get("address")}).scalar_one()
        q = Q.new_quote(c, b, user["id"], source, "Draft", client_id)
        c.execute(text("UPDATE quotes SET transcript = :t WHERE id = :q"), {"t": text_in[:20000], "q": q["id"]})
        for kind, rel, mime in saved:
            c.execute(text("INSERT INTO quote_files (quote_id, kind, path, mime) VALUES (:q, :k, :p, :m)"), {"q": q["id"], "k": kind, "p": rel, "m": mime})
        Q.apply_draft(c, q, d, b, book)
        log(c, b["id"], user["id"], "quote.drafted", q["id"], source=source)
    return Q.out(Q.load(q["id"], b["id"]))


class HeaderIn(BaseModel):
    title: str | None = Field(default=None, max_length=120)
    scope: str | None = Field(default=None, max_length=4000)
    clientId: str | None = None
    taxRate: float | None = Field(default=None, ge=0, le=50)
    depositPct: float | None = Field(default=None, ge=0, le=100)
    validUntil: str | None = None


@router.post("/quotes/{qid}")
def update_quote(qid: str, body: HeaderIn, user: dict = Depends(member)):
    q = _q(qid, user)
    _editable(q)
    m = body.model_dump(exclude_unset=True)
    cols = {"title": "title", "scope": "scope", "clientId": "client_id", "taxRate": "tax_rate", "depositPct": "deposit_pct", "validUntil": "valid_until"}
    ch = {cols[k]: (uid(v) if k == "clientId" and v else v) for k, v in m.items()}
    if "client_id" in ch and ch["client_id"] and not db.row("SELECT 1 FROM clients WHERE id = :c AND business_id = :b", c=ch["client_id"], b=user["business_id"]):
        raise HTTPException(status_code=404, detail="client_not_found")
    if ch:
        db.execute(f"UPDATE quotes SET {', '.join(f'{c} = :{c}' for c in ch)}, updated_at = now() WHERE id = :q", q=q["id"], **ch)
    return get_quote(qid, user)


class OptionIn(BaseModel):
    recommended: bool | None = None
    tier: Tier = "single"
    name: str = Field(min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=600)
    copyFrom: str | None = None    # duplicate another option's lines (quick good-better-best)


@router.post("/quotes/{qid}/options")
def add_option(qid: str, body: OptionIn, user: dict = Depends(member)):
    q = _q(qid, user)
    _editable(q)
    if len(q["options"]) >= 3:
        raise HTTPException(status_code=409, detail="max_three_options")
    with db.engine.begin() as c:
        oid = Q.add_option(c, q["id"], body.tier, body.name, body.description or "", len(q["options"]))
        if body.copyFrom:
            src = next((o for o in q["options"] if str(o["id"]) == body.copyFrom), None)
            for j, ln in enumerate(src["lines"] if src else []):
                Q.insert_line(c, q["id"], oid, dict(ln), j)
    return get_quote(qid, user)


@router.post("/quotes/{qid}/options/{oid}")
def update_option(qid: str, oid: str, body: OptionIn, user: dict = Depends(member)):
    q = _q(qid, user)
    _editable(q)
    db.execute("UPDATE quote_options SET tier = :t, name = :n, description = :d WHERE id = :o AND quote_id = :q",
               t=body.tier, n=body.name, d=body.description, o=uid(oid), q=q["id"])
    if body.recommended is not None:   # one recommended option at most: the client page preselects it
        db.execute("UPDATE quote_options SET recommended = (id = :o AND :r) WHERE quote_id = :q", o=uid(oid), r=body.recommended, q=q["id"])
    return get_quote(qid, user)


@router.post("/quotes/{qid}/options/{oid}/delete")
def delete_option(qid: str, oid: str, user: dict = Depends(member)):
    q = _q(qid, user)
    _editable(q)
    if len(q["options"]) <= 1:
        raise HTTPException(status_code=409, detail="last_option")
    db.execute("DELETE FROM quote_options WHERE id = :o AND quote_id = :q", o=uid(oid), q=q["id"])
    return get_quote(qid, user)


class LineIn(BaseModel):
    optionId: str | None = None          # empty = an optional add-on
    priceItemId: str | None = None       # pick from the price book; name/unit/prices then default from it
    kind: Kind = "material"
    name: str | None = Field(default=None, max_length=200)
    description: str | None = Field(default=None, max_length=600)
    qty: float = Field(default=1, ge=0, le=1_000_000)
    unit: str | None = Field(default=None, max_length=20)
    unitCost: float | None = Field(default=None, ge=0)
    unitPrice: float | None = Field(default=None, ge=0)
    taxable: bool | None = None


def _line_values(body: LineIn, b: dict, user) -> dict:
    from app.services.pricing import sell_price
    item = None
    if body.priceItemId:
        item = db.row("SELECT * FROM price_items WHERE id = :i AND business_id = :b", i=uid(body.priceItemId), b=user["business_id"])
        if not item:
            raise HTTPException(status_code=404, detail="item_not_found")
    cost = body.unitCost if body.unitCost is not None else (item["unit_cost"] if item else 0)
    price = body.unitPrice if body.unitPrice is not None else (
        sell_price(item["unit_cost"], item["unit_price"], b["default_margin_pct"]) if item else
        (b["labor_rate"] if body.kind == "labor" else sell_price(cost, None, b["default_margin_pct"])))
    name = body.name or (item["name"] if item else None)
    if not name:
        raise HTTPException(status_code=422, detail="name_required")
    return {"price_item_id": item["id"] if item else None, "kind": item["kind"] if item and not body.name else body.kind, "name": name,
            "description": body.description, "qty": body.qty, "unit": body.unit or (item["unit"] if item else "hr" if body.kind == "labor" else "ea"),
            "unit_cost": cost, "unit_price": price,
            "taxable": body.taxable if body.taxable is not None else (item["taxable"] if item else body.kind != "labor"), "needs_price": False}


@router.post("/quotes/{qid}/lines")
def add_line(qid: str, body: LineIn, user: dict = Depends(member)):
    q = _q(qid, user)
    _editable(q)
    if body.optionId and not any(str(o["id"]) == uid(body.optionId) for o in q["options"]):
        raise HTTPException(status_code=404, detail="option_not_found")
    with db.engine.begin() as c:
        Q.insert_line(c, q["id"], uid(body.optionId) if body.optionId else None, _line_values(body, _biz(user), user), 999, is_addon=not body.optionId)
    return get_quote(qid, user)


@router.post("/quotes/{qid}/lines/{lid}")
def update_line(qid: str, lid: str, body: LineIn, user: dict = Depends(member)):
    q = _q(qid, user)
    _editable(q)
    v = _line_values(body, _biz(user), user)
    n = db.execute("""UPDATE quote_lines SET price_item_id = :price_item_id, kind = :kind, name = :name, description = :description, qty = :qty,
                      unit = :unit, unit_cost = :unit_cost, unit_price = :unit_price, taxable = :taxable, needs_price = false
                      WHERE id = :l AND quote_id = :q""", l=uid(lid), q=q["id"], **v)
    if not n:
        raise HTTPException(status_code=404, detail="not_found")
    return get_quote(qid, user)


@router.post("/quotes/{qid}/lines/{lid}/delete")
def delete_line(qid: str, lid: str, user: dict = Depends(member)):
    q = _q(qid, user)
    _editable(q)
    db.execute("DELETE FROM quote_lines WHERE id = :l AND quote_id = :q", l=uid(lid), q=q["id"])
    return get_quote(qid, user)


class SendIn(BaseModel):
    channels: list[Literal["email", "sms", "whatsapp"]] = Field(default_factory=lambda: ["email"])
    message: str | None = Field(default=None, max_length=600)


@router.post("/quotes/{qid}/send")
def send_quote(qid: str, body: SendIn, user: dict = Depends(member)):
    require_active(user["business_id"])
    q = _q(qid, user)
    _editable(q)
    o = Q.out(q)
    if o["unpriced"]:
        raise HTTPException(status_code=409, detail="unpriced_lines")
    if o["unconfirmed"]:
        raise HTTPException(status_code=409, detail="unconfirmed_measurements")
    if not any(opt["lines"] for opt in o["options"]):
        raise HTTPException(status_code=409, detail="empty_quote")
    if not q["client"]:
        raise HTTPException(status_code=409, detail="client_required")
    b = _biz(user)
    msg = body.message or f"Your estimate for {q['title']} is ready. Review the options, sign and pay the deposit online."
    sent = notify.send_link(b, q["client"], "quote", f"Estimate {o['number']} from {b['name']}", msg, Q.public_url(q), q["id"], body.channels)
    with db.engine.begin() as c:
        c.execute(text("UPDATE quotes SET status = CASE WHEN status = 'draft' THEN 'sent' ELSE status END, sent_at = coalesce(sent_at, now()) WHERE id = :q"),
                  {"q": q["id"]})
        log(c, b["id"], user["id"], "quote.sent", q["id"], channels=sent)
    return {"sent": sent, "link": Q.public_url(q), "quote": get_quote(qid, user)}


@router.get("/quotes/{qid}/pdf")
def quote_pdf(qid: str, user: dict = Depends(member)):
    q = _q(qid, user)
    data = pdf.quote(_biz(user), Q.out(q, internal=False))
    return Response(data, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="quote-{q["number"] + 1000}.pdf"'})


@router.get("/quotes/{qid}/files/{fid}")
def quote_file(qid: str, fid: str, user: dict = Depends(member)):
    from fastapi.responses import FileResponse
    q = _q(qid, user)
    r = db.row("SELECT path, mime FROM quote_files WHERE id = :f AND quote_id = :q", f=uid(fid), q=q["id"])
    if not r:
        raise HTTPException(status_code=404, detail="not_found")
    return FileResponse(storage.path(r["path"]), media_type=r["mime"])


