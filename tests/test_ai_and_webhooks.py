"""AI drafts are priced by us, not the model; webhooks are verified."""
import hashlib
import hmac
import json
import time

from fastapi.testclient import TestClient

from app import db
from app.main import app
from app.services import ai, payments
from app.services import quotes as Q
from tests.helpers import contractor


def test_model_output_is_repriced_from_the_price_book():
    c = contractor()
    bid = c.get("/api/v1/me").json()["business"]["id"]
    b = db.row("SELECT * FROM businesses WHERE id = :b", b=bid)
    book = db.rows("SELECT * FROM price_items WHERE business_id = :b", b=bid)
    cond = next(i for i in book if i["name"].startswith("3 ton"))
    d = {"title": "AC swap", "scope": "Swap the AC.", "client": {"name": None, "phone": None, "email": None, "address": None}, "notes": [],
         "options": [{"tier": "good", "name": "Repair", "description": "", "lines": [
             {"price_item_id": "00000000-0000-0000-0000-000000000000", "name": "capacitor", "kind": "material", "qty": 1, "unit": "ea",
              "estimated_unit_price": 1.0, "note": None},                                      # invented id, close name -> matched
             {"price_item_id": None, "name": "Custom bracket", "kind": "material", "qty": 2, "unit": "ea", "estimated_unit_price": 40, "note": None}]},
             {"tier": "best", "name": "Replace", "description": "", "lines": [
                 {"price_item_id": str(cond["id"]), "name": "whatever", "kind": "fee", "qty": 1, "unit": "x", "estimated_unit_price": 0.01, "note": None}]}],
         "addons": []}
    with db.engine.begin() as conn:
        q = Q.new_quote(conn, b, None, "text")
        Q.apply_draft(conn, q, d, b, book)
    out = Q.out(Q.load(q["id"], bid))
    good, best = out["options"]
    cap = next(ln for ln in good["lines"] if ln["name"].startswith("Capacitor"))
    assert cap["unitPrice"] == 195 and not cap["needsPrice"]
    bracket = next(ln for ln in good["lines"] if ln["name"] == "Custom bracket")
    assert bracket["needsPrice"] and bracket["unitPrice"] == 40
    assert best["lines"][0]["name"] == cond["name"] and best["lines"][0]["unitPrice"] == 2835 and best["lines"][0]["kind"] == "equipment"
    assert out["unpriced"] == 1


def test_matching_by_alias():
    book = [{"id": "1", "name": "3 ton 16 SEER condenser", "aliases": ["condenser", "ac unit"]}, {"id": "2", "name": "Permit", "aliases": []}]
    assert ai.match("new AC unit", book)["id"] == "1"
    assert ai.match("permits", book)["id"] == "2"
    assert ai.match("garden gnome", book) is None


def _stripe_sig(raw: bytes, secret: str, t: int | None = None) -> str:
    t = t or int(time.time())
    return f"t={t},v1=" + hmac.new(secret.encode(), f"{t}.".encode() + raw, hashlib.sha256).hexdigest()


def test_stripe_webhook_verifies_and_marks_paid(monkeypatch):
    monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "whsec_test")
    c = contractor()
    bid = c.get("/api/v1/me").json()["business"]["id"]
    db.execute("UPDATE businesses SET stripe_account_id = 'acct_1', stripe_charges_enabled = true, payment_provider = 'stripe' WHERE id = :b", b=bid)
    p = db.write_row("""INSERT INTO payments (business_id, purpose, provider, amount, currency) VALUES (:b, 'deposit', 'stripe', 100, 'USD') RETURNING id""", b=bid)
    ev = {"id": "evt_1", "type": "checkout.session.completed", "account": "acct_1",
          "data": {"object": {"payment_status": "paid", "payment_intent": "pi_1", "metadata": {"payment_id": str(p["id"])}}}}
    raw = json.dumps(ev).encode()
    api = TestClient(app)
    assert api.post("/webhooks/stripe", content=raw, headers={"Stripe-Signature": _stripe_sig(raw, "wrong")}).status_code == 401
    assert api.post("/webhooks/stripe", content=raw, headers={"Stripe-Signature": _stripe_sig(raw, "whsec_test", int(time.time()) - 900)}).status_code == 401
    assert api.post("/webhooks/stripe", content=raw, headers={"Stripe-Signature": _stripe_sig(raw, "whsec_test")}).json()["outcome"] == "paid"
    assert api.post("/webhooks/stripe", content=raw, headers={"Stripe-Signature": _stripe_sig(raw, "whsec_test")}).json()["outcome"] == "duplicate"
    other = {**ev, "id": "evt_2", "account": "acct_someone_else"}
    raw2 = json.dumps(other).encode()
    assert api.post("/webhooks/stripe", content=raw2, headers={"Stripe-Signature": _stripe_sig(raw2, "whsec_test")}).json()["outcome"] == "no_payment"
    assert db.row("SELECT status FROM payments WHERE id = :i", i=p["id"])["status"] == "paid"


def test_tap_webhook_trusts_only_the_tap_api(monkeypatch):
    c = contractor(country="SA")
    bid = c.get("/api/v1/me").json()["business"]["id"]
    p = db.write_row("""INSERT INTO payments (business_id, purpose, provider, amount, currency) VALUES (:b, 'deposit', 'tap', 500, 'SAR') RETURNING id""", b=bid)
    answers = {"chg_ok": ("CAPTURED", str(p["id"])), "chg_fake": ("DECLINED", str(p["id"]))}
    monkeypatch.setattr(payments, "tap_charge_status", lambda cid: answers[cid])
    api = TestClient(app)
    assert api.post("/webhooks/tap", json={"id": "chg_fake", "status": "CAPTURED"}).json()["outcome"] == "declined"   # body lies, API says no
    assert db.row("SELECT status FROM payments WHERE id = :i", i=p["id"])["status"] == "pending"
    assert api.post("/webhooks/tap", json={"id": "chg_ok"}).json()["outcome"] == "paid"


def test_paddle_subscription_webhook(monkeypatch):
    from app.routes import billing
    monkeypatch.setenv("PADDLE_WEBHOOK_SECRET", "pdl_secret")
    monkeypatch.setenv("PADDLE_PRICE_TEAM_MONTHLY", "pri_team_m")
    c = contractor()
    bid = c.get("/api/v1/me").json()["business"]["id"]
    ev = {"event_id": "evt_p1", "event_type": "subscription.created", "occurred_at": "2026-12-29T10:00:00Z",
          "data": {"id": "sub_1", "status": "active", "customer_id": "ctm_1", "custom_data": {"business_id": bid},
                   "items": [{"price": {"id": "pri_team_m"}}], "current_billing_period": {"ends_at": "2027-01-29T10:00:00Z"}}}
    raw = json.dumps(ev).encode()
    ts = int(time.time())
    sig = f"ts={ts};h1=" + hmac.new(b"pdl_secret", f"{ts}:".encode() + raw, hashlib.sha256).hexdigest()
    api = TestClient(app)
    assert api.post("/webhooks/paddle", content=raw, headers={"Paddle-Signature": "ts=1;h1=bad"}).status_code == 401
    assert api.post("/webhooks/paddle", content=raw, headers={"Paddle-Signature": sig}).json()["outcome"] == "subscription:active"
    b = db.row("SELECT plan, plan_status FROM businesses WHERE id = :b", b=bid)
    assert (b["plan"], b["plan_status"]) == ("team", "active")
    assert billing.subscription_state(db.row("SELECT * FROM businesses WHERE id = :b", b=bid))["locked"] is False
