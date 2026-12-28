"""Jobs: status, costs on site (expenses, hours, receipts), change orders, invoices, recorded payments."""
import json
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy import text

from app import db
from app.deps import member, owner
from app.routes.billing import require_active
from app.security import new_token
from app.services import jobs as J, notify, pdf, quotes as Q, storage
from app.util import f, iso, log, number, uid

router = APIRouter(prefix="/api/v1", tags=["jobs"])


def _biz(user):
    return db.row("SELECT * FROM businesses WHERE id = :b", b=user["business_id"])


def _job(jid: str, user) -> dict:
    j = db.row("SELECT * FROM jobs WHERE id = :j AND business_id = :b", j=uid(jid), b=user["business_id"])
    if not j:
        raise HTTPException(status_code=404, detail="not_found")
    return j


def job_summary(j: dict, b: dict) -> dict:
    client = db.row("SELECT id, name, phone, email, address FROM clients WHERE id = :c", c=j["client_id"]) if j["client_id"] else None
    cost = J.costing(j, b)
    return {"id": str(j["id"]), "number": number("J", j["number"]), "title": j["title"], "status": j["status"],
            "scheduledFor": iso(j["scheduled_for"]), "quoteId": str(j["quote_id"]), "createdAt": iso(j["created_at"]),
            "completedAt": iso(j["completed_at"]), "client": {**client, "id": str(client["id"])} if client else None,
            "quotedTotal": f(j["quoted_total"]), "costing": cost}


@router.get("/jobs")
def list_jobs(status: str = "", user: dict = Depends(member)):
    b = _biz(user)
    rows = db.rows("SELECT * FROM jobs WHERE business_id = :b AND (:s = '' OR status = :s) ORDER BY created_at DESC LIMIT 200", b=b["id"], s=status)
    return {"jobs": [job_summary(j, b) for j in rows]}


@router.get("/jobs/{jid}")
def get_job(jid: str, user: dict = Depends(member)):
    b = _biz(user)
    j = _job(jid, user)
    q = Q.load(j["quote_id"], b["id"])
    expenses = db.rows("SELECT * FROM job_expenses WHERE job_id = :j ORDER BY spent_on DESC, created_at DESC", j=j["id"])
    cos = db.rows("SELECT * FROM change_orders WHERE job_id = :j ORDER BY number", j=j["id"])
    invoices = db.rows("SELECT * FROM invoices WHERE job_id = :j ORDER BY number", j=j["id"])
    pays = db.rows("SELECT * FROM payments WHERE job_id = :j ORDER BY created_at", j=j["id"])
    return {**job_summary(j, b), "currency": b["currency"],
            "scope": [Q.line_out(ln, True) for ln in Q.chosen_lines(q)],
            "option": next((o["name"] for o in q["options"] if o["id"] == q["selected_option_id"]), None),
            "expenses": [{"id": str(e["id"]), "kind": e["kind"], "description": e["description"], "amount": f(e["amount"]), "hours": f(e["hours"]),
                          "spentOn": iso(e["spent_on"]), "hasReceipt": bool(e["receipt_path"])} for e in expenses],
            "changeOrders": [J.change_order_out(co, b) for co in cos],
            "invoices": [J.invoice_out(i) for i in invoices],
            "payments": [{"id": str(p["id"]), "purpose": p["purpose"], "method": p["provider"], "amount": f(p["amount"]), "status": p["status"],
                          "paidAt": iso(p["paid_at"]), "createdAt": iso(p["created_at"])} for p in pays]}


class StatusIn(BaseModel):
    status: Literal["scheduled", "in_progress", "completed", "cancelled"]
    scheduledFor: str | None = None


@router.post("/jobs/{jid}/status")
def set_status(jid: str, body: StatusIn, user: dict = Depends(member)):
    j = _job(jid, user)
    db.execute("""UPDATE jobs SET status = :s, scheduled_for = coalesce(CAST(:d AS date), scheduled_for),
                  completed_at = CASE WHEN :s = 'completed' THEN now() ELSE NULL END WHERE id = :j""", s=body.status, d=body.scheduledFor, j=j["id"])
    return get_job(jid, user)


@router.post("/jobs/{jid}/expenses")
async def add_expense(jid: str, kind: Literal["material", "labor", "subcontract", "equipment", "other"] = Form(default="material"),
                      description: str = Form(min_length=1, max_length=300), amount: float = Form(ge=0, le=10_000_000),
                      hours: float | None = Form(default=None, ge=0, le=10_000), spentOn: str | None = Form(default=None),
                      receipt: UploadFile | None = File(default=None), user: dict = Depends(member)):
    j = _job(jid, user)
    rel = (await storage.save(user["business_id"], "receipt", receipt))[0] if receipt else None
    db.execute("""INSERT INTO job_expenses (job_id, kind, description, amount, hours, receipt_path, spent_on, created_by)
                  VALUES (:j, :k, :d, :a, :h, :r, coalesce(CAST(:s AS date), current_date), :u)""",
               j=j["id"], k=kind, d=description.strip(), a=amount, h=hours, r=rel, s=spentOn or None, u=user["id"])
    return get_job(jid, user)


@router.post("/jobs/{jid}/expenses/{eid}/delete")
def delete_expense(jid: str, eid: str, user: dict = Depends(member)):
    j = _job(jid, user)
    db.execute("DELETE FROM job_expenses WHERE id = :e AND job_id = :j", e=uid(eid), j=j["id"])
    return get_job(jid, user)


@router.get("/jobs/{jid}/expenses/{eid}/receipt")
def receipt(jid: str, eid: str, user: dict = Depends(member)):
    j = _job(jid, user)
    e = db.row("SELECT receipt_path FROM job_expenses WHERE id = :e AND job_id = :j", e=uid(eid), j=j["id"])
    if not e or not e["receipt_path"]:
        raise HTTPException(status_code=404, detail="not_found")
    return FileResponse(storage.path(e["receipt_path"]))


# ---------------------------------------------------------------- change orders

class COLine(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    qty: float = Field(ge=-1_000_000, le=1_000_000)       # negative = taking something out of the job
    unit: str = Field(default="ea", max_length=20)
    unitPrice: float = Field(ge=0, le=10_000_000)
    unitCost: float = Field(default=0, ge=0, le=10_000_000)
    kind: Literal["material", "labor", "equipment", "fee"] = "material"
    taxable: bool = True


class COIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    reason: str | None = Field(default=None, max_length=2000)
    lines: list[COLine] = Field(min_length=1, max_length=50)


def _co_json(body: COIn) -> str:
    return json.dumps([{"name": ln.name, "qty": ln.qty, "unit": ln.unit, "unit_price": ln.unitPrice, "unit_cost": ln.unitCost,
                        "kind": ln.kind, "taxable": ln.taxable} for ln in body.lines])


@router.post("/jobs/{jid}/change-orders")
def add_change_order(jid: str, body: COIn, user: dict = Depends(member)):
    j = _job(jid, user)
    if j["status"] in ("completed", "cancelled"):
        raise HTTPException(status_code=409, detail="job_closed")
    with db.engine.begin() as c:
        n = db.next_number(c, user["business_id"], f"co:{j['id']}")
        c.execute(text("""INSERT INTO change_orders (business_id, job_id, number, title, reason, public_token, lines)
                          VALUES (:b, :j, :n, :t, :r, :tok, CAST(:l AS jsonb))"""),
                  {"b": user["business_id"], "j": j["id"], "n": n, "t": body.title, "r": body.reason, "tok": new_token(18), "l": _co_json(body)})
    return get_job(jid, user)


def _co(cid: str, user) -> dict:
    co = db.row("SELECT * FROM change_orders WHERE id = :i AND business_id = :b", i=uid(cid), b=user["business_id"])
    if not co:
        raise HTTPException(status_code=404, detail="not_found")
    return co


@router.post("/change-orders/{cid}")
def update_change_order(cid: str, body: COIn, user: dict = Depends(member)):
    co = _co(cid, user)
    if co["status"] != "draft":
        raise HTTPException(status_code=409, detail="change_order_locked")
    db.execute("UPDATE change_orders SET title = :t, reason = :r, lines = CAST(:l AS jsonb) WHERE id = :i", t=body.title, r=body.reason,
               l=_co_json(body), i=co["id"])
    return get_job(str(co["job_id"]), user)


class SendIn(BaseModel):
    channels: list[Literal["email", "sms", "whatsapp"]] = Field(default_factory=lambda: ["email"])


@router.post("/change-orders/{cid}/send")
def send_change_order(cid: str, body: SendIn, user: dict = Depends(member)):
    co = _co(cid, user)
    if co["status"] not in ("draft", "sent"):
        raise HTTPException(status_code=409, detail="change_order_locked")
    b = _biz(user)
    j = db.row("SELECT * FROM jobs WHERE id = :j", j=co["job_id"])
    client = db.row("SELECT * FROM clients WHERE id = :c", c=j["client_id"]) if j["client_id"] else None
    out = J.change_order_out(co, b)
    sent = notify.send_link(b, client, "change_order", f"Change order {out['number']} for {j['title']}",
                            f"A change to your job needs your approval: {co['title']} ({b['currency']} {out['totals']['total']:,.2f}).",
                            out["publicUrl"], co["id"], body.channels)
    db.execute("UPDATE change_orders SET status = 'sent' WHERE id = :i", i=co["id"])
    return {"sent": sent, "link": out["publicUrl"], "job": get_job(str(co["job_id"]), user)}


# ---------------------------------------------------------------- invoices

@router.post("/jobs/{jid}/invoice")
def make_invoice(jid: str, user: dict = Depends(member)):
    require_active(user["business_id"])
    b = _biz(user)
    j = _job(jid, user)
    with db.engine.begin() as c:
        c.execute(text("UPDATE invoices SET status = 'void' WHERE job_id = :j AND status = 'draft'"), {"j": j["id"]})
        inv = J.create_invoice(c, j, b)
        log(c, b["id"], user["id"], "invoice.created", inv["id"], total=str(inv["total"]))
    return J.invoice_out(inv)


@router.get("/invoices")
def list_invoices(status: str = "", user: dict = Depends(member)):
    rows = db.rows("SELECT * FROM invoices WHERE business_id = :b AND (:s = '' OR status = :s) ORDER BY issued_at DESC LIMIT 200",
                   b=user["business_id"], s=status)
    return {"invoices": [J.invoice_out(r) for r in rows]}


def _invoice(iid: str, user) -> dict:
    inv = db.row("SELECT * FROM invoices WHERE id = :i AND business_id = :b", i=uid(iid), b=user["business_id"])
    if not inv:
        raise HTTPException(status_code=404, detail="not_found")
    return inv


@router.get("/invoices/{iid}")
def get_invoice(iid: str, user: dict = Depends(member)):
    return J.invoice_out(_invoice(iid, user))


@router.post("/invoices/{iid}/send")
def send_invoice(iid: str, body: SendIn, user: dict = Depends(member)):
    inv = _invoice(iid, user)
    if inv["status"] == "void":
        raise HTTPException(status_code=409, detail="invoice_void")
    b = _biz(user)
    out = J.invoice_out(inv)
    client = db.row("SELECT * FROM clients WHERE id = :c", c=inv["client_id"]) if inv["client_id"] else None
    sent = notify.send_link(b, client, "invoice", f"Invoice {out['number']} from {b['name']}",
                            f"Your invoice is ready. Balance due: {b['currency']} {out['balance']:,.2f}.", out["publicUrl"], inv["id"], body.channels)
    db.execute("UPDATE invoices SET status = CASE WHEN status = 'draft' THEN 'sent' ELSE status END WHERE id = :i", i=inv["id"])
    with db.engine.begin() as c:
        from app.services.payments import refresh_invoice
        refresh_invoice(c, inv["id"])
    return {"sent": sent, "link": out["publicUrl"], "invoice": get_invoice(iid, user)}


class PauseIn(BaseModel):
    paused: bool


@router.post("/invoices/{iid}/reminders")
def pause_reminders(iid: str, body: PauseIn, user: dict = Depends(member)):
    inv = _invoice(iid, user)
    db.execute("UPDATE invoices SET reminders_paused = :p WHERE id = :i", p=body.paused, i=inv["id"])
    return get_invoice(iid, user)


class PaymentIn(BaseModel):
    amount: float = Field(gt=0, le=10_000_000)
    method: Literal["bank_transfer", "cash", "check"] = "bank_transfer"
    purpose: Literal["deposit", "balance", "change_order"] = "balance"
    note: str | None = Field(default=None, max_length=300)


@router.post("/jobs/{jid}/payments")
def record_payment(jid: str, body: PaymentIn, user: dict = Depends(owner)):
    """Money the contractor received outside the app (transfer, cash, check)."""
    from app.services import payments
    b = _biz(user)
    j = _job(jid, user)
    with db.engine.begin() as c:
        inv = c.execute(text("SELECT id FROM invoices WHERE job_id = :j AND status <> 'void' ORDER BY number DESC LIMIT 1"), {"j": j["id"]}).first()
        payments.record_manual(c, b, body.purpose, body.amount, body.method, job_id=j["id"], quote_id=j["quote_id"],
                               invoice_id=inv[0] if inv else None, note=body.note)
        if inv:
            payments.refresh_invoice(c, inv[0])
        log(c, b["id"], user["id"], "payment.recorded", j["id"], amount=body.amount, method=body.method)
    return get_job(jid, user)


@router.get("/invoices/{iid}/pdf")
def invoice_pdf(iid: str, user: dict = Depends(member)):
    inv = _invoice(iid, user)
    data = pdf.invoice(_biz(user), J.invoice_out(inv, internal=False))
    return Response(data, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="invoice-{inv["number"] + 1000}.pdf"'})
