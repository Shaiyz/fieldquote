"""Create FieldQuote's own plans in Paddle (Solo, Team, Business; monthly and yearly, USD) and print the .env lines.

    uv run python scripts/paddle_setup.py [--webhook-url https://<api host>/webhooks/paddle]

Reuses products/prices that already exist (custom_data.fq_plan / fq_cycle). Never archives or deletes anything.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.routes.billing import PLANS, paddle  # noqa: E402

EVENTS = ["subscription.created", "subscription.updated", "subscription.activated", "subscription.trialing", "subscription.past_due",
          "subscription.paused", "subscription.resumed", "subscription.canceled",
          "transaction.completed", "adjustment.created", "adjustment.updated"]  # the last three feed referral commissions


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--webhook-url")
    a = ap.parse_args()
    products = paddle("GET", "/products", params={"status": "active", "per_page": 200}).get("data") or []
    lines = []
    for code, p in PLANS.items():
        prod = next((x for x in products if (x.get("custom_data") or {}).get("fq_plan") == code), None) or paddle("POST", "/products", {
            "name": f"FieldQuote {p['name']}", "tax_category": "saas", "custom_data": {"fq_plan": code}})["data"]
        prices = paddle("GET", "/prices", params={"product_id": prod["id"], "status": "active", "per_page": 200}).get("data") or []
        for cycle, interval in (("monthly", "month"), ("yearly", "year")):
            cents = str(p[cycle] * 100)
            pr = next((x for x in prices if (x.get("custom_data") or {}).get("fq_cycle") == cycle and x["unit_price"]["amount"] == cents), None) or paddle(
                "POST", "/prices", {"product_id": prod["id"], "description": f"{p['name']} {cycle}", "unit_price": {"amount": cents, "currency_code": "USD"},
                                    "billing_cycle": {"interval": interval, "frequency": 1}, "custom_data": {"fq_plan": code, "fq_cycle": cycle}})["data"]
            lines.append(f"PADDLE_PRICE_{code.upper()}_{cycle.upper()}={pr['id']}")
    print("\nAdd to .env:\n" + "\n".join(lines))
    if a.webhook_url:
        n = paddle("POST", "/notification-settings", {"description": "FieldQuote subscriptions", "destination": a.webhook_url, "type": "url",
                                                      "subscribed_events": EVENTS, "api_version": 1})["data"]
        print(f"PADDLE_WEBHOOK_SECRET={n['endpoint_secret_key']}")


if __name__ == "__main__":
    main()
