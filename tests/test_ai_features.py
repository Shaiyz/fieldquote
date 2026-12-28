"""Follow-ups, photo measurements and pricing hints."""
from datetime import datetime, timedelta, timezone

from app import db
from app.services import followups, quotes as Q
from tests.helpers import contractor

NOON_NY = datetime(2027, 1, 12, 17, 0, tzinfo=timezone.utc)      # 12:00 in New York


def sent_quote(c, days_ago: int):
    q = c.post("/api/v1/quotes/draft", data={"notes": "Replace capacitor, 1 hour"}).json()
    cl = c.post("/api/v1/clients", json={"name": "Dana White", "email": "dana@example.com", "phone": "+15555550100"}).json()
    c.post(f"/api/v1/quotes/{q['id']}", json={"clientId": cl["id"]})
    assert c.post(f"/api/v1/quotes/{q['id']}/send", json={"channels": ["email"]}).status_code == 200
    db.execute("UPDATE quotes SET sent_at = :t, valid_until = NULL WHERE id = :q", t=NOON_NY - timedelta(days=days_ago), q=q["id"])
    return q["id"]


def steps(qid):
    return [r["step"] for r in db.rows("SELECT step FROM followups WHERE doc_id = :d ORDER BY step", d=qid)]


def test_quote_followups_once_per_step_in_working_hours():
    c = contractor()
    qid = sent_quote(c, 3)
    followups.run(NOON_NY - timedelta(hours=12))                       # midnight locally: quiet hours
    assert steps(qid) == []
    followups.run(NOON_NY)
    assert steps(qid) == [0]                                           # 2-day follow-up
    followups.run(NOON_NY + timedelta(hours=1))
    assert steps(qid) == [0]                                           # not twice
    followups.run(NOON_NY + timedelta(days=8))                         # 11 days after sending: jumps to the last step
    assert steps(qid) == [0, 2]
    msg = db.row("SELECT message, channels FROM followups WHERE doc_id = :d AND step = 0", d=qid)
    assert "Dana" in msg["message"] and msg["channels"] == {"email": "skipped", "sms": "skipped"}
    v = c.get(f"/api/v1/quotes/{qid}").json()
    assert len(v["followups"]) == 2 and v["nextFollowUp"] is None


def test_no_followups_after_a_decision_or_when_paused():
    c = contractor()
    paused, approved = sent_quote(c, 3), sent_quote(c, 3)
    c.post(f"/api/v1/quotes/{paused}/followups", json={"paused": True})
    db.execute("UPDATE quotes SET status = 'approved' WHERE id = :q", q=approved)
    followups.run(NOON_NY)
    assert steps(paused) == [] and steps(approved) == []


def test_ai_text_is_checked_before_sending():
    facts = {"amount": None, "locale": "en"}
    assert followups.safe("Hi Dana, just checking in on your estimate. - Cool Air", facts)
    assert not followups.safe("Approve today and get 10% off!", facts)
    assert not followups.safe("Pay here: https://evil.example", facts)
    assert not followups.safe("Your new total is $1,999.", facts)
    assert followups.safe("Balance USD 1,250.00 is still open.", {"amount": "USD 1,250.00", "locale": "en"})


def test_measurements_must_be_confirmed_and_scale_lines():
    c = contractor("roofing")
    bid = c.get("/api/v1/me").json()["business"]["id"]
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=bid)
    book = db.rows("SELECT * FROM price_items WHERE business_id = :b", b=bid)
    shingles = next(i for i in book if i["name"] == "Architectural shingles")
    d = {"title": "Roof replacement", "scope": "", "client": {"name": "Ann Lee", "phone": None, "email": "ann@example.com", "address": None}, "notes": [],
         "measurements": [{"id": "m1", "label": "Roof area incl. 10% waste", "value": 26.4, "unit": "sq", "basis": "2 planes 40x30 ft, 6/12 pitch x1.118, +10%",
                           "confidence": "medium"}, {"id": "bad", "label": "x", "value": "n/a", "unit": "", "basis": "", "confidence": "high"}],
         "options": [{"tier": "single", "name": "Replace", "description": "", "lines": [
             {"price_item_id": str(shingles["id"]), "name": "shingles", "kind": "material", "qty": 26.4, "unit": "sq", "estimated_unit_price": None,
              "note": None, "measurement_id": "m1"},
             {"price_item_id": None, "name": "Gutter guard", "kind": "material", "qty": 1, "unit": "ea", "estimated_unit_price": 10, "note": None,
              "measurement_id": "invented"}]}], "addons": []}
    with db.engine.begin() as conn:
        q = Q.new_quote(conn, b, None, "photo", "Roof", None)
        Q.apply_draft(conn, q, d, b, book)
        conn.execute(Q.text("UPDATE quote_lines SET needs_price = false WHERE quote_id = :q"), {"q": q["id"]})
    cl = c.post("/api/v1/clients", json={"name": "Ann Lee", "email": "ann@example.com"}).json()
    v = c.post(f"/api/v1/quotes/{q['id']}", json={"clientId": cl["id"]}).json()
    assert v["unconfirmed"] == 1 and len(v["measurements"]) == 1 and v["measurements"][0]["lineIds"]
    assert c.post(f"/api/v1/quotes/{q['id']}/send", json={}).json()["error"] == "unconfirmed_measurements"
    v = c.post(f"/api/v1/quotes/{q['id']}/measurements/m1", json={"value": 30}).json()     # tape measure says 30
    line = next(ln for ln in v["options"][0]["lines"] if ln["name"] == "Architectural shingles")
    assert line["qty"] == 30 and v["unconfirmed"] == 0
    assert c.post(f"/api/v1/quotes/{q['id']}/send", json={}).status_code == 200


def test_fake_draft_reads_area_from_notes():
    c = contractor("remodeling")
    q = c.post("/api/v1/quotes/draft", data={"notes": "Bathroom floor 64 sq ft, new tile"}).json()
    assert q["measurements"][0]["value"] == 64 and q["unconfirmed"] == 1
    tile = next(ln for ln in q["options"][0]["lines"] if ln["name"].startswith("Porcelain tile"))
    assert tile["qty"] == 64 and tile["measurementId"] == "m1"


def _history_quote(c, b, book, total_item, qty, status, tiers=("single",), pick=0):
    item = next(i for i in book if i["name"] == total_item)
    with db.engine.begin() as conn:
        q = Q.new_quote(conn, b, None, "manual", "Past", None)
        oids = [Q.add_option(conn, q["id"], t, t, "", i) for i, t in enumerate(tiers)]
        for oid in oids:
            Q.insert_line(conn, q["id"], oid, {"price_item_id": item["id"], "kind": item["kind"], "name": item["name"], "qty": qty, "unit": item["unit"],
                                               "unit_cost": item["unit_cost"], "unit_price": float(item["unit_cost"]) * 1.35, "taxable": True}, 0)
        conn.execute(Q.text("UPDATE quotes SET status = :s, sent_at = now(), selected_option_id = :o WHERE id = :q"),
                     {"s": status, "o": oids[pick] if status == "approved" else None, "q": q["id"]})


def test_pricing_hints_from_history():
    c = contractor()
    bid = c.get("/api/v1/me").json()["business"]["id"]
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=bid)
    book = db.rows("SELECT * FROM price_items WHERE business_id = :b", b=bid)
    for _ in range(3):
        _history_quote(c, b, book, "3 ton 16 SEER condenser", 1, "approved", ("good", "better", "best"), pick=1)
    for _ in range(3):
        _history_quote(c, b, book, "3 ton 16 SEER condenser", 3, "declined")
    cur = c.post("/api/v1/quotes", json={"title": "Big job"}).json()
    item = next(i for i in book if i["name"] == "3 ton 16 SEER condenser")
    c.post(f"/api/v1/quotes/{cur['id']}/lines", json={"optionId": cur["options"][0]["id"], "priceItemId": str(item["id"]), "qty": 3, "unitPrice": 4000})
    h = c.get(f"/api/v1/quotes/{cur['id']}/hints").json()
    kinds = {x["kind"]: x for x in h["hints"]}
    assert h["enoughData"] and kinds["tier"]["tier"] == "better" and kinds["tier"]["share"] == 100
    assert kinds["total_high"]["wonMax"] == 2835.0 and kinds["total_high"]["rateAbove"] == 0
    assert kinds["line_high"]["wonMedian"] == 2835.0
    oid = cur["options"][0]["id"]
    v = c.post(f"/api/v1/quotes/{cur['id']}/options/{oid}", json={"tier": "single", "name": "Recommended", "recommended": True}).json()
    assert v["options"][0]["recommended"] is True


def test_invoice_reminders_after_due_date():
    from tests.test_flow import SIG
    from fastapi.testclient import TestClient
    from app.main import app
    c = contractor()
    qid = sent_quote(c, 0)
    token = db.row("SELECT public_token FROM quotes WHERE id = :q", q=qid)["public_token"]
    opt = c.get(f"/api/v1/quotes/{qid}").json()["options"][0]["id"]
    TestClient(app).post(f"/api/v1/public/quotes/{token}/approve", json={"optionId": opt, "signerName": "Dana White", "signature": SIG, "agree": True})
    job = c.get("/api/v1/jobs").json()["jobs"][0]
    inv = c.post(f"/api/v1/jobs/{job['id']}/invoice").json()
    c.post(f"/api/v1/invoices/{inv['id']}/send", json={"channels": ["email"]})
    db.execute("UPDATE invoices SET due_date = :d WHERE id = :i", d=(NOON_NY - timedelta(days=4)).date(), i=inv["id"])
    followups.run(NOON_NY)
    v = c.get(f"/api/v1/invoices/{inv['id']}").json()
    assert [r["step"] for r in v["reminders"]] == [2] and "outstanding" in v["reminders"][0]["message"]
