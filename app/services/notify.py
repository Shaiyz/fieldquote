"""Email (Resend), SMS (Twilio) and WhatsApp (Meta Cloud API, e.g. the adateck verified app). Every send is logged in
`messages`; a channel without keys is logged as `skipped`, so local dev works with no accounts at all."""
import logging

import httpx
from sqlalchemy import text

from app import config, db

log = logging.getLogger("notify")


def _record(business_id, channel, to, kind, ref_id, status, error=None):
    try:
        with db.engine.begin() as c:
            c.execute(text("""INSERT INTO messages (business_id, channel, recipient, kind, ref_id, status, error)
                              VALUES (:b, :ch, :to, :k, :r, :s, :e)"""),
                      {"b": business_id, "ch": channel, "to": to, "k": kind, "r": ref_id, "s": status, "e": (error or "")[:500] or None})
    except Exception:
        log.exception("message log failed")
    return status


def email(business_id, to: str, kind: str, subject: str, html: str, ref_id=None, reply_to: str | None = None) -> str:
    key, sender = config.env("RESEND_API_KEY"), config.env("EMAIL_FROM", f"{config.PRODUCT_NAME} <onboarding@resend.dev>")
    if not key:
        log.info("email skipped (no RESEND_API_KEY): %s -> %s", subject, to)
        return _record(business_id, "email", to, kind, ref_id, "skipped")
    body = {"from": sender, "to": [to], "subject": subject, "html": html}
    if reply_to:
        body["reply_to"] = reply_to
    try:
        r = httpx.post("https://api.resend.com/emails", json=body, headers={"Authorization": f"Bearer {key}"}, timeout=15)
        r.raise_for_status()
        return _record(business_id, "email", to, kind, ref_id, "sent")
    except Exception as e:
        return _record(business_id, "email", to, kind, ref_id, "failed", str(e))


def sms(business_id, to: str, kind: str, body: str, ref_id=None) -> str:
    sid, tok, sender = config.env("TWILIO_ACCOUNT_SID"), config.env("TWILIO_AUTH_TOKEN"), config.env("TWILIO_FROM")
    if not (sid and tok and sender):
        log.info("sms skipped (no Twilio keys): %s", to)
        return _record(business_id, "sms", to, kind, ref_id, "skipped")
    try:
        r = httpx.post(f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json", data={"To": to, "From": sender, "Body": body},
                       auth=(sid, tok), timeout=15)
        r.raise_for_status()
        return _record(business_id, "sms", to, kind, ref_id, "sent")
    except Exception as e:
        return _record(business_id, "sms", to, kind, ref_id, "failed", str(e))


def whatsapp(business_id, to: str, kind: str, params: list[str], ref_id=None, lang: str = "en") -> str:
    """An approved template (WHATSAPP_TEMPLATE_<KIND>, e.g. WHATSAPP_TEMPLATE_QUOTE) with body parameters. Outside a
    24-hour customer window WhatsApp only delivers templates, so every client message is one."""
    token, phone_id = config.env("WHATSAPP_TOKEN"), config.env("WHATSAPP_PHONE_NUMBER_ID")
    template = config.env(f"WHATSAPP_TEMPLATE_{kind.upper()}")
    if not (token and phone_id and template):
        log.info("whatsapp skipped (no token, number or template for %s): %s", kind, to)
        return _record(business_id, "whatsapp", to, kind, ref_id, "skipped")
    body = {"messaging_product": "whatsapp", "to": to.lstrip("+"), "type": "template",
            "template": {"name": template, "language": {"code": "ar" if lang == "ar" else "en_US"},
                         "components": [{"type": "body", "parameters": [{"type": "text", "text": p} for p in params]}]}}
    version = config.env("WHATSAPP_API_VERSION", "v21.0")
    try:
        r = httpx.post(f"https://graph.facebook.com/{version}/{phone_id}/messages", json=body,
                       headers={"Authorization": f"Bearer {token}"}, timeout=15)
        r.raise_for_status()
        return _record(business_id, "whatsapp", to, kind, ref_id, "sent")
    except Exception as e:   # never log the token
        return _record(business_id, "whatsapp", to, kind, ref_id, "failed", str(e).split("access_token")[0])


def send_link(business: dict, client: dict | None, kind: str, subject: str, message: str, link: str, ref_id, channels: list[str]) -> dict:
    """Send a client link (quote, change order, invoice) on the channels asked for. Returns {channel: status}."""
    out = {}
    if not client:
        return out
    name = business["name"]
    if "email" in channels and client.get("email"):
        html = (f"<p>Hi {client['name']},</p><p>{message}</p><p><a href='{link}' style='display:inline-block;background:#155e4b;color:#fff;"
                f"padding:12px 20px;border-radius:999px;text-decoration:none'>Open</a></p><p>{name}</p>")
        out["email"] = email(business["id"], client["email"], kind, subject, html, ref_id, reply_to=business.get("email"))
    if "sms" in channels and client.get("phone"):
        out["sms"] = sms(business["id"], client["phone"], kind, f"{name}: {message} {link}", ref_id)
    if "whatsapp" in channels and client.get("phone"):
        out["whatsapp"] = whatsapp(business["id"], client["phone"], kind, [client["name"], name, link], ref_id, business.get("locale", "en"))
    return out
