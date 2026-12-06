import logging
import os
from html import escape

import httpx

from email_guard import _assert_safe_email
from core import env, admin_emails

logger = logging.getLogger(__name__)
EMAIL_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
EMAIL_FROM_NAME = "Vastra Couture"
EMAIL_REPLY_TO = "vastracouture1994@gmail.com"


async def send_email(*, to: list[str], subject: str, html: str, idempotency_key: str | None = None) -> bool:
    """Best-effort send; never raises so order flows are not broken by email issues."""
    try:
        _assert_safe_email(subject, html)
        key = os.environ.get("EMERGENT_EMAIL_KEY")
        if not key or not to:
            logger.warning("Email skipped: not configured")
            return False
        payload = {"to": to, "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME,
                   "contact_email": EMAIL_REPLY_TO}
        if idempotency_key:
            payload["idempotency_key"] = idempotency_key
        async with httpx.AsyncClient(timeout=20) as c:
            resp = await c.post(f"{EMAIL_BASE.rstrip('/')}/api/v1/email/send",
                                headers={"X-Email-Key": key}, json=payload)
        if resp.status_code == 202:
            return True
        logger.warning("Email not sent: status %s", resp.status_code)
    except Exception as exc:
        logger.error("Email error: %s", type(exc).__name__)
    return False


def site_url(path: str = "") -> str:
    return env("PUBLIC_SITE_URL").rstrip("/") + path


def layout(title: str, body_html: str) -> str:
    return (
        '<table role="presentation" width="100%" style="background:#F7F2EA;padding:24px 0"><tr><td align="center">'
        '<table role="presentation" width="560" style="background:#FDFBF7;border:1px solid #E3D3B4;border-radius:10px;'
        'font-family:Georgia,serif;color:#2D241E">'
        '<tr><td style="padding:24px 28px;border-bottom:2px solid #C59B27;text-align:center">'
        '<div style="font-size:26px;color:#581825;letter-spacing:1px">Vastra Couture</div>'
        '<div style="font-size:12px;color:#8A6A1F;font-style:italic">Where tradition meets elegance</div></td></tr>'
        f'<tr><td style="padding:24px 28px;font-family:Arial,sans-serif;font-size:15px;line-height:1.6">'
        f'<h2 style="font-family:Georgia,serif;color:#581825;font-weight:normal;margin:0 0 12px">{escape(title)}</h2>'
        f'{body_html}</td></tr>'
        '<tr><td style="padding:16px 28px;border-top:1px solid #E3D3B4;font-family:Arial,sans-serif;font-size:12px;color:#6E6259">'
        'Sent by Vastra Couture. We never ask for your password or card details by email.</td></tr>'
        '</table></td></tr></table>'
    )


async def email_admins(subject: str, title: str, body_html: str, key: str | None = None):
    await send_email(to=admin_emails(), subject=f"[Vastra Admin] {subject}", html=layout(title, body_html),
                     idempotency_key=key)
