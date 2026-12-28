"""Automatic follow-ups: quotes the client hasn't answered (2, 5, 10 days after sending by default) and invoices with a
balance (on the due date, then 3 and 7 days after). One message per document per run, only between 9:00 and 19:00 in
the company's time zone, never after the client decides. The text is written by the AI from the facts we give it and is
checked before sending: no discounts, no new prices, no links of its own (we add the client link)."""
import logging
import re
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import text

from app import db
from app.routes.billing import subscription_state
from app.services import ai, notify, quotes as Q
from app.util import number

log = logging.getLogger("followups")
QUIET_START, QUIET_END = 9, 19


def local_hour(b: dict, now: datetime) -> int:
    try:
        return now.astimezone(ZoneInfo(b["timezone"])).hour
    except Exception:
        return now.hour


def due_step(start: datetime, days: list[int], now: datetime, sent_steps: set[int]) -> int | None:
    """The latest step whose time has come, if it (or a later one) wasn't sent yet. Missed earlier steps are skipped."""
    passed = [i for i, d in enumerate(days) if now >= start + timedelta(days=d)]
    if not passed:
        return None
    step = max(passed)
    return None if any(s >= step for s in sent_steps) else step


def fallback_text(kind: str, step: int, facts: dict) -> str:
    ar = facts["locale"] == "ar"
    if kind == "quote":
        if ar:
            return (f"مرحباً {facts['client']}، نود التأكد من وصول عرض السعر \"{facts['title']}\". يمكنك مراجعة الخيارات والموافقة من الرابط، "
                    f"ونحن جاهزون للإجابة على أي سؤال. {facts['business']}")
        lead = "just checking you received" if not facts["viewed"] else "thanks for taking a look at"
        return (f"Hi {facts['client']}, {lead} your estimate for {facts['title']}. Happy to answer any questions or adjust the options. "
                f"You can approve it from the link anytime. - {facts['business']}")
    if ar:
        return f"مرحباً {facts['client']}، تذكير ودي بفاتورة {facts['title']}، المتبقي {facts['amount']}. يمكنك الدفع من الرابط. شكراً لك، {facts['business']}"
    return (f"Hi {facts['client']}, a friendly reminder that invoice {facts['title']} has {facts['amount']} outstanding. "
            f"You can pay securely from the link. Thank you! - {facts['business']}")


BANNED = re.compile(r"(discount|% ?off|\boff\b|coupon|promo|free of charge|خصم|تخفيض|مجان|https?://|www\.)", re.I)


def safe(textv: str, facts: dict) -> bool:
    """Reject AI text that promises discounts, adds links, or mentions money we didn't give it."""
    if not textv or len(textv) > 600 or BANNED.search(textv):
        return False
    allowed = {re.sub(r"\D", "", facts.get("amount") or "")}
    for m in re.findall(r"\d[\d,\.]{2,}", textv):
        if re.sub(r"\D", "", m) not in allowed:
            return False
    return True


def write(kind: str, step: int, facts: dict) -> str:
    if ai.provider() == "fake":
        return fallback_text(kind, step, facts)
    try:
        t = ai.followup(kind, step, facts)
    except Exception:
        log.exception("follow-up text failed")
        t = ""
    return t if safe(t, facts) else fallback_text(kind, step, facts)


def _send(b: dict, client: dict, kind: str, doc_id, step: int, facts: dict, link: str, subject: str) -> str | None:
    with db.engine.begin() as c:   # claim the step first: two runners never send it twice
        if not c.execute(text("""INSERT INTO followups (business_id, doc_kind, doc_id, step, message) VALUES (:b, :k, :d, :s, '')
                                 ON CONFLICT DO NOTHING RETURNING id"""), {"b": b["id"], "k": kind, "d": doc_id, "s": step}).first():
            return None
    msg = write(kind, step, facts)
    sent = notify.send_link(b, client, f"followup_{kind}", subject, msg, link, doc_id, list(b["followup_channels"] or ["email"]))
    import json
    db.execute("UPDATE followups SET message = :m, channels = CAST(:c AS jsonb), sent_at = now() WHERE doc_kind = :k AND doc_id = :d AND step = :s",
               m=msg, c=json.dumps(sent), k=kind, d=doc_id, s=step)
    return msg


def run(now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    out = {"quotes": 0, "invoices": 0, "quiet": 0}
    for b in db.rows("SELECT * FROM businesses WHERE followups_enabled"):
        if subscription_state(b)["locked"]:
            continue
        if not (QUIET_START <= local_hour(b, now) < QUIET_END):
            out["quiet"] += 1
            continue
        for q in db.rows("""SELECT q.* FROM quotes q WHERE q.business_id = :b AND q.status IN ('sent','viewed') AND NOT q.followups_paused
                            AND q.sent_at IS NOT NULL AND q.client_id IS NOT NULL AND (q.valid_until IS NULL OR q.valid_until >= CAST(:today AS date))""",
                         b=b["id"], today=now.date()):
            sent = {r["step"] for r in db.rows("SELECT step FROM followups WHERE doc_kind = 'quote' AND doc_id = :d", d=q["id"])}
            step = due_step(q["sent_at"], list(b["quote_followup_days"] or []), now, sent)
            if step is None:
                continue
            client = db.row("SELECT * FROM clients WHERE id = :c", c=q["client_id"])
            facts = {"client": client["name"].split()[0], "business": b["name"], "title": q["title"], "viewed": q["status"] == "viewed",
                     "locale": b["locale"], "trade": b["trade"], "amount": None, "step": step + 1}
            if _send(b, client, "quote", q["id"], step, facts, Q.public_url(q), f"Following up: estimate {number('Q', q['number'])} from {b['name']}"):
                out["quotes"] += 1
        for inv in db.rows("""SELECT i.* FROM invoices i WHERE i.business_id = :b AND i.status IN ('sent','partially_paid') AND NOT i.reminders_paused
                              AND i.due_date IS NOT NULL AND i.client_id IS NOT NULL""", b=b["id"]):
            from app.services.jobs import invoice_out
            o = invoice_out(inv, internal=True)
            if o["balance"] <= 0:
                continue
            sent = {r["step"] for r in db.rows("SELECT step FROM followups WHERE doc_kind = 'invoice' AND doc_id = :d", d=inv["id"])}
            start = datetime.combine(inv["due_date"], datetime.min.time(), tzinfo=timezone.utc)
            step = due_step(start, list(b["invoice_reminder_days"] or []), now, sent)
            if step is None:
                continue
            client = db.row("SELECT * FROM clients WHERE id = :c", c=inv["client_id"])
            amount = f"{inv['currency']} {o['balance']:,.2f}"
            facts = {"client": client["name"].split()[0], "business": b["name"], "title": o["number"], "viewed": True, "locale": b["locale"],
                     "trade": b["trade"], "amount": amount, "step": step + 1}
            if _send(b, client, "invoice", inv["id"], step, facts, o["publicUrl"], f"Reminder: invoice {o['number']} from {b['name']}"):
                out["invoices"] += 1
    return out


def history(kind: str, doc_id) -> list[dict]:
    from app.util import iso
    return [{"step": r["step"] + 1, "message": r["message"], "channels": r["channels"], "sentAt": iso(r["sent_at"])}
            for r in db.rows("SELECT * FROM followups WHERE doc_kind = :k AND doc_id = :d ORDER BY step", k=kind, d=doc_id)]


def next_due(b: dict, q: dict) -> str | None:
    """When the next quote follow-up is planned (for the editor), or None."""
    if not b["followups_enabled"] or q["followups_paused"] or q["status"] not in ("sent", "viewed") or not q["sent_at"]:
        return None
    done = {r["step"] for r in db.rows("SELECT step FROM followups WHERE doc_kind = 'quote' AND doc_id = :d", d=q["id"])}
    for i, d in enumerate(b["quote_followup_days"] or []):
        if all(s < i for s in done):
            return (q["sent_at"] + timedelta(days=d)).isoformat()
    return None


