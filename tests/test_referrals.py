"""Referral program: codes at signup, percent precedence (user > call center > default), Paddle commissions, refunds, payouts."""
import hashlib
import hmac
import json
import time
import uuid

from fastapi.testclient import TestClient

from app import db
from app.main import app
from tests.helpers import signed_in


def cfg(sets: str) -> None:
    db.execute("INSERT INTO referral_settings (id) VALUES (1) ON CONFLICT DO NOTHING")
    db.execute("UPDATE referral_settings SET " + sets)


def admin() -> TestClient:
    email = f"admin{uuid.uuid4().hex[:6]}@fieldquote.test"
    db.execute("INSERT INTO users (email, role) VALUES (:e, 'super_admin')", e=email)
    return signed_in(email)


def onboard(c: TestClient, code: str | None = None):
    return c.post("/api/v1/onboarding", json={"name": f"Co {uuid.uuid4().hex[:5]}", "trade": "plumbing", "country": "US", "referralCode": code})


def paddle(api: TestClient, ev: dict, monkeypatch) -> str:
    monkeypatch.setenv("PADDLE_WEBHOOK_SECRET", "pdl_secret")
    raw = json.dumps(ev).encode()
    ts = int(time.time())
    sig = f"ts={ts};h1=" + hmac.new(b"pdl_secret", f"{ts}:".encode() + raw, hashlib.sha256).hexdigest()
    r = api.post("/webhooks/paddle", content=raw, headers={"Paddle-Signature": sig})
    assert r.status_code == 200, r.text
    return r.json()["outcome"]


def txn(bid: str, tid: str, subtotal_cents: int, billed="2026-12-29T10:00:00Z") -> dict:
    return {"event_id": f"evt_{tid}", "event_type": "transaction.completed", "occurred_at": billed,
            "data": {"id": tid, "status": "completed", "customer_id": "ctm_x", "custom_data": {"business_id": bid}, "currency_code": "USD",
                     "billed_at": billed, "details": {"totals": {"subtotal": str(subtotal_cents), "discount": "0", "tax": "0"}}}}


def test_user_referral_default_and_override(monkeypatch):
    cfg("enabled = true, default_pct = 20, months = 12, hold_days = 0")
    referrer = signed_in()
    assert onboard(referrer).status_code == 200
    me = referrer.get("/api/v1/referrals/me").json()
    code = me["referrer"]["code"]
    assert me["referrer"]["effective"] == {"pct": 20.0, "months": 12, "source": "default"}
    assert TestClient(app).get(f"/api/v1/public/referral/{code.lower()}").json()["valid"] is True

    assert onboard(signed_in(), "NOPE99").json()["error"] == "bad_referral_code"
    new = signed_in()
    assert onboard(new, code).status_code == 200
    bid = new.get("/api/v1/me").json()["business"]["id"]
    api = TestClient(app)
    assert paddle(api, txn(bid, "txn_a1", 13900), monkeypatch) == "referral:earned"
    assert paddle(api, {**txn(bid, "txn_a1", 13900), "event_id": "evt_again"}, monkeypatch) == "referral:duplicate"
    assert referrer.get("/api/v1/referrals/me").json()["referrer"]["balance"]["available"] == 27.8

    # super admin gives this user 30%: new payments use 30, old lines keep 20
    a = admin()
    uid = referrer.get("/api/v1/me").json()["user"]["id"]
    r = a.post(f"/api/v1/admin/users/{uid}/referral", json={"commissionPct": 30}).json()
    assert r["effective"]["source"] == "referrer" and r["effective"]["pct"] == 30.0
    assert paddle(api, txn(bid, "txn_a2", 13900), monkeypatch) == "referral:earned"
    lines = referrer.get("/api/v1/referrals/me").json()["commissions"]
    assert sorted(x["pct"] for x in lines) == [20.0, 30.0]

    # refund of the 30% payment takes it back
    adj = {"event_id": "evt_adj1", "event_type": "adjustment.updated", "occurred_at": "2026-12-30T10:00:00Z",
           "data": {"id": "adj_1", "action": "refund", "status": "approved", "transaction_id": "txn_a2", "totals": {"subtotal": "13900"}}}
    assert paddle(api, adj, monkeypatch) == "referral:reversed"
    assert referrer.get("/api/v1/referrals/me").json()["referrer"]["balance"]["available"] == 27.8

    # payout clears the balance
    rid = referrer.get("/api/v1/referrals/me").json()["referrer"]["id"]
    po = a.post("/api/v1/admin/payouts", json={"referrerId": rid, "reference": "WIRE-1"}).json()["payout"]
    assert po["amount"] == 27.8
    assert referrer.get("/api/v1/referrals/me").json()["referrer"]["balance"]["available"] == 0
    assert a.post("/api/v1/admin/payouts", json={"referrerId": rid}).json()["error"] == "nothing_to_pay"


def test_own_code_and_non_admin_blocked():
    u = signed_in()
    assert onboard(u).status_code == 200
    code = u.get("/api/v1/referrals/me").json()["referrer"]["code"]
    assert u.get("/api/v1/admin/referrals").status_code == 403
    other = signed_in()
    assert onboard(other, code).status_code == 200   # someone else may use it
    with db.engine.begin() as c:
        from app.services import referrals
        try:
            referrals.attach(c, other.get("/api/v1/me").json()["business"]["id"], code, u.get("/api/v1/me").json()["user"]["id"])
            raise AssertionError("own code accepted")
        except Exception as e:
            assert getattr(e, "detail", "") == "own_referral_code"


def test_call_center_rate_applies_to_agents_and_center_is_paid(monkeypatch):
    cfg("enabled = true, default_pct = 20, months = 12, hold_days = 0")
    a = admin()
    cc = a.post("/api/v1/admin/call-centers", json={"name": "Riyadh Calls", "commissionPct": 35}).json()
    ali = a.post(f"/api/v1/admin/call-centers/{cc['id']}/agents", json={"name": "Ali", "code": "ali-2026"}).json()
    sara = a.post(f"/api/v1/admin/call-centers/{cc['id']}/agents", json={"name": "Sara", "commissionPct": 40}).json()
    assert ali["code"] == "ALI2026" and ali["effective"] == {"pct": 35.0, "months": 12, "source": "call_center"}
    assert sara["effective"]["source"] == "referrer" and sara["effective"]["pct"] == 40.0

    api = TestClient(app)
    for agent, tid in ((ali, "txn_c1"), (sara, "txn_c2")):
        c = signed_in()
        assert onboard(c, agent["code"]).status_code == 200
        assert paddle(api, txn(c.get("/api/v1/me").json()["business"]["id"], tid, 10000), monkeypatch) == "referral:earned"
    detail = a.get(f"/api/v1/admin/call-centers/{cc['id']}").json()
    assert detail["callCenter"]["balance"]["available"] == 75.0   # 35 + 40
    # changing the center's percent changes future lines for agents without their own
    a.post(f"/api/v1/admin/call-centers/{cc['id']}", json={"commissionPct": 25})
    assert a.get(f"/api/v1/admin/call-centers/{cc['id']}").json()["agents"][0]["effective"]["pct"] in (25.0, 40.0)

    portal = cc["portalUrl"].rsplit("/", 1)[1]
    p = api.get(f"/api/v1/public/partners/{portal}").json()
    assert p["balance"]["available"] == 75.0 and len(p["agents"]) == 2
    assert "payoutDetails" not in p["agents"][0]
    assert a.post("/api/v1/admin/payouts", json={"referrerId": ali["id"]}).json()["error"] == "agents_are_paid_through_their_call_center"
    assert a.post("/api/v1/admin/payouts", json={"callCenterId": cc["id"]}).json()["payout"]["amount"] == 75.0


def test_window_hold_and_admin_assign(monkeypatch):
    cfg("enabled = true, default_pct = 10, months = 1, hold_days = 30")
    a = admin()
    cc = a.post("/api/v1/admin/call-centers", json={"name": "Phone Sales", "commissionPct": 10}).json()
    agent = a.post(f"/api/v1/admin/call-centers/{cc['id']}/agents", json={"name": "Omar"}).json()
    c = signed_in()
    assert onboard(c).status_code == 200
    bid = c.get("/api/v1/me").json()["business"]["id"]
    assert a.post(f"/api/v1/admin/businesses/{bid}/referrer", json={"code": agent["code"]}).json()["referrer"]["code"] == agent["code"]
    api = TestClient(app)
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    assert paddle(api, txn(bid, "txn_w1", 7900, now), monkeypatch) == "referral:earned"
    later = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 60 * 86400))
    assert paddle(api, txn(bid, "txn_w2", 7900, later), monkeypatch) == "referral:window_over"
    bal = a.get(f"/api/v1/admin/call-centers/{cc['id']}").json()["callCenter"]["balance"]
    assert bal["held"] == 7.9 and bal["available"] == 0   # still in the 30-day refund window
    biz = [b for b in a.get("/api/v1/admin/businesses").json()["businesses"] if b["id"] == bid][0]
    assert biz["referral"]["callCenter"] == "Phone Sales"
    cfg("months = 12, hold_days = 0, default_pct = 20")


def test_dev_admin_login(monkeypatch):
    from app import config
    api = TestClient(app)
    monkeypatch.setattr(config, "DEV_ADMIN_LOGIN", False)
    assert api.get("/api/v1/auth/dev").json()["adminLogin"] is False
    assert api.post("/api/v1/auth/dev-admin").status_code == 404
    monkeypatch.setattr(config, "DEV_ADMIN_LOGIN", True)
    r = api.post("/api/v1/auth/dev-admin")
    assert r.status_code == 200 and r.json()["next"] == "/dashboard"
    assert api.get("/api/v1/me").json()["user"]["role"] == "super_admin"
    assert api.get("/api/v1/admin/referrals").status_code == 200
