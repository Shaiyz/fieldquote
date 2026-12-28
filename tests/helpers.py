import uuid

from fastapi.testclient import TestClient

from app.main import app


def signed_in(email: str | None = None) -> TestClient:
    c = TestClient(app)
    email = email or f"u{uuid.uuid4().hex[:8]}@example.com"
    code = c.post("/api/v1/auth/request-code", json={"email": email}).json()["devCode"]
    r = c.post("/api/v1/auth/verify", json={"email": email, "code": code})
    assert r.status_code == 200, r.text
    return c


def contractor(trade: str = "hvac", country: str = "US") -> TestClient:
    c = signed_in()
    r = c.post("/api/v1/onboarding", json={"name": f"Cool Air {uuid.uuid4().hex[:4]}", "trade": trade, "country": country})
    assert r.status_code == 200, r.text
    return c
