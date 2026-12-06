import hashlib
import hmac
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import HTTPException

from core import env, logger

RZP_BASE = "https://api.razorpay.com/v1"
SR_BASE = "https://apiv2.shiprocket.in/v1/external"
TIMEOUT = httpx.Timeout(20.0, connect=6.0)


# ---------- Razorpay ----------
def razorpay_ready() -> bool:
    return bool(env("RAZORPAY_KEY_ID") and env("RAZORPAY_KEY_SECRET"))


def _rzp_auth():
    return (env("RAZORPAY_KEY_ID"), env("RAZORPAY_KEY_SECRET"))


async def rzp(method: str, path: str, json: dict | None = None, headers: dict | None = None) -> dict:
    if not razorpay_ready():
        raise HTTPException(503, "Online payment abhi set up ho raha hai — please try again soon.")
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as c:
            r = await c.request(method, f"{RZP_BASE}{path}", auth=_rzp_auth(), json=json, headers=headers)
    except httpx.HTTPError as exc:
        logger.error("Razorpay network error: %s", type(exc).__name__)
        raise HTTPException(502, "Payment service se baat nahi ho payi. Please try again.")
    if r.status_code >= 400:
        logger.error("Razorpay %s %s -> %s", method, path.split("/")[1], r.status_code)
        raise HTTPException(502, "Payment service se baat nahi ho payi. Please try again.")
    return r.json()


def verify_payment_signature(order_id: str, payment_id: str, signature: str) -> bool:
    secret = env("RAZORPAY_KEY_SECRET")
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def verify_webhook_signature(raw: bytes, signature: str | None) -> bool:
    secret = env("RAZORPAY_WEBHOOK_SECRET")
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


async def rzp_refund(payment_id: str, amount_paise: int, idem: str) -> dict:
    return await rzp("POST", f"/payments/{payment_id}/refund",
                     json={"amount": amount_paise, "speed": "normal"},
                     headers={"X-Refund-Idempotency": idem})


# ---------- Shiprocket ----------
_sr = {"token": None, "exp": None}


def shiprocket_ready() -> bool:
    return bool(env("SHIPROCKET_EMAIL") and env("SHIPROCKET_PASSWORD"))


async def sr(method: str, path: str, retry: bool = True, **kwargs) -> dict:
    if not shiprocket_ready():
        raise HTTPException(503, "Shipping service abhi connect nahi hua hai.")
    t = datetime.now(timezone.utc)
    try:
        return await _sr_call(method, path, retry, t, **kwargs)
    except httpx.HTTPError as exc:
        logger.error("Shiprocket network error: %s", type(exc).__name__)
        raise HTTPException(502, "Shipping service se connect nahi ho paya.")


async def _sr_call(method: str, path: str, retry: bool, t, **kwargs) -> dict:
    async with httpx.AsyncClient(timeout=TIMEOUT) as c:
        if not _sr["token"] or t >= _sr["exp"]:
            r = await c.post(f"{SR_BASE}/auth/login",
                             json={"email": env("SHIPROCKET_EMAIL"), "password": env("SHIPROCKET_PASSWORD")})
            if r.status_code >= 400 or not r.json().get("token"):
                logger.error("Shiprocket auth failed %s", r.status_code)
                raise HTTPException(502, "Shipping service se connect nahi ho paya.")
            _sr["token"], _sr["exp"] = r.json()["token"], t + timedelta(days=9)
        r = await c.request(method, f"{SR_BASE}{path}", headers={"Authorization": f"Bearer {_sr['token']}"}, **kwargs)
    if r.status_code == 401 and retry:
        _sr["token"] = None
        return await sr(method, path, retry=False, **kwargs)
    if r.status_code >= 400:
        logger.error("Shiprocket %s -> %s", path.split("?")[0], r.status_code)
        raise HTTPException(502, "Shipping service ne request accept nahi ki.")
    return r.json()


async def sr_rate(pickup: str, delivery: str, weight: float) -> dict:
    data = await sr("GET", "/courier/serviceability/",
                    params={"pickup_postcode": pickup, "delivery_postcode": delivery, "weight": weight, "cod": 0})
    couriers = (data.get("data") or {}).get("available_courier_companies") or []
    if not couriers:
        raise HTTPException(422, "Is pincode par abhi delivery available nahi hai. Please check the pincode.")
    best = min(couriers, key=lambda c: float(c.get("rate") or c.get("freight_charge") or 1e9))
    return {"rate": int(round(float(best.get("rate") or best.get("freight_charge")))),
            "courier": best.get("courier_name", ""), "courier_id": best.get("courier_company_id"),
            "etd_days": int(best.get("estimated_delivery_days") or 5), "etd": best.get("etd", "")}
