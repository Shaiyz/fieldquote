"""Tell the contractor (owner's email) when a client views, signs or pays."""
from app import config, db
from app.services import notify


def contractor(business_id, subject: str, body: str, link: str | None = None) -> None:
    owner = db.row("SELECT email FROM users WHERE business_id = :b AND role = 'owner' ORDER BY created_at LIMIT 1", b=business_id)
    if not owner:
        return
    cta = f"<p><a href='{link or config.SITE_URL + '/dashboard'}'>Open {config.PRODUCT_NAME}</a></p>"
    notify.email(business_id, owner["email"], "contractor_alert", subject, f"<p>{body}</p>{cta}")
