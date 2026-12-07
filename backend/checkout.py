import json
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request, Header
from pydantic import BaseModel, ConfigDict, Field, EmailStr, StringConstraints

from core import (db, env, new_id, now, now_iso, rate_limit, honeypot, block_bots, security_log, notify_admin,
                  client_ip, limiter)
from integrations import rzp, razorpay_ready, verify_payment_signature, verify_webhook_signature, shiprocket_ready
from orders_service import (price_items, coupon_discount, shipping_quote, reserve, release, finalize, apply_tracking,
                            short)
from emailer import email_admins

router = APIRouter(prefix="/api")

Str = Annotated[str, StringConstraints(strip_whitespace=True)]
UUID = Annotated[str, StringConstraints(pattern=r"^[0-9a-f\-]{36}$")]
STATES = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh",
          "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana",
          "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep",
          "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry",
          "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand",
          "West Bengal"]


class Item(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: UUID
    variant_id: UUID
    qty: int = Field(ge=1, le=10)


class Items(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[Item] = Field(min_length=1, max_length=20)


class Customer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]
    email: EmailStr
    phone: Annotated[str, StringConstraints(pattern=r"^[6-9][0-9]{9}$")]


class Address(BaseModel):
    model_config = ConfigDict(extra="forbid")
    line1: Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=160)]
    line2: Annotated[str, StringConstraints(strip_whitespace=True, max_length=160)] = ""
    landmark: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    city: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=60)]
    state: str
    pincode: Annotated[str, StringConstraints(pattern=r"^[1-9][0-9]{5}$")]


class QuoteIn(Items):
    pincode: Annotated[str, StringConstraints(pattern=r"^[1-9][0-9]{5}$")]
    coupon: Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)] = ""
    email: EmailStr | None = None
    phone: str | None = Field(None, max_length=10)


class InitiateIn(Items):
    idempotency_key: UUID
    customer: Customer
    address: Address
    coupon: Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)] = ""
    website: str = ""


class VerifyIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    checkout_id: UUID
    razorpay_order_id: str = Field(max_length=60)
    razorpay_payment_id: str = Field(max_length=60)
    razorpay_signature: str = Field(max_length=200)


@router.get("/checkout/config")
async def checkout_config():
    return {"payments_ready": razorpay_ready(), "shipping_ready": shiprocket_ready(), "states": STATES}


@router.post("/cart/validate")
async def validate_cart(body: Items, request: Request):
    rate_limit(request, "cart", 120, 60)
    lines, problems = await price_items([i.model_dump() for i in body.items])
    return {"lines": lines, "problems": problems, "subtotal": sum(l["line_total"] for l in lines)}


@router.post("/checkout/quote")
async def quote(body: QuoteIn, request: Request):
    rate_limit(request, "quote", 30, 60)
    lines, problems = await price_items([i.model_dump() for i in body.items])
    if not lines:
        raise HTTPException(409, "Bag mein koi available item nahi hai.")
    subtotal = sum(l["line_total"] for l in lines)
    discount, code = await coupon_discount(body.coupon, subtotal, body.email, body.phone)
    ship = await shipping_quote(body.pincode, lines, subtotal - discount)
    return {"lines": lines, "problems": problems, "subtotal": subtotal, "discount": discount, "coupon": code,
            **ship, "total": subtotal - discount + ship["shipping"]}


@router.post("/checkout/initiate")
async def initiate(body: InitiateIn, request: Request):
    honeypot(body.website)
    block_bots(request)
    rate_limit(request, "checkout", 10, 300)
    if body.address.state not in STATES:
        raise HTTPException(422, "Please select a valid state.")
    existing = await db.checkouts.find_one({"idempotency_key": body.idempotency_key}, {"_id": 0})
    if existing:
        if existing["status"] == "pending":
            return public_checkout(existing)
        raise HTTPException(409, "Yeh checkout pehle hi process ho chuka hai. Please refresh the page.")
    if not razorpay_ready():
        raise HTTPException(503, "Online payment abhi set up ho raha hai — please try again soon.")
    lines, problems = await price_items([i.model_dump() for i in body.items])
    if problems:
        raise HTTPException(409, {"message": "Kuch items ka stock badal gaya hai. Bag update kar diya gaya hai.",
                                  "problems": problems})
    subtotal = sum(l["line_total"] for l in lines)
    email, phone = body.customer.email.lower(), body.customer.phone
    discount, code = await coupon_discount(body.coupon, subtotal, email, phone)
    ship = await shipping_quote(body.address.pincode, lines, subtotal - discount)
    total = subtotal - discount + ship["shipping"]
    if total <= 0:
        raise HTTPException(422, "Order total sahi nahi hai.")
    co = {"id": new_id(), "idempotency_key": body.idempotency_key, "status": "reserving",
          "customer": {"name": body.customer.name, "email": email, "phone": phone},
          "address": body.address.model_dump(), "lines": lines, "subtotal": subtotal, "discount": discount,
          "coupon": code, "shipping": ship["shipping"], "courier_id": ship["courier_id"],
          "estimated_delivery": ship["estimated_delivery"], "total": total, "ip": client_ip(request),
          "created_at": now_iso(), "expires_at": (now() + timedelta(minutes=15)).isoformat()}
    try:
        await db.checkouts.insert_one(co.copy())
    except Exception:
        raise HTTPException(409, "Aapka checkout already chal raha hai. Please wait.")
    try:
        reserved = await reserve(lines)
    except Exception:
        await db.checkouts.update_one({"id": co["id"]}, {"$set": {"status": "stock_failed"}})
        raise
    if not reserved:
        await db.checkouts.update_one({"id": co["id"]}, {"$set": {"status": "stock_failed"}})
        raise HTTPException(409, {"message": "Sorry, koi item abhi-abhi sold out ho gaya. Bag update kar diya gaya hai.",
                                  "problems": [{"variant_id": l["variant_id"], "reason": "check"} for l in lines]})
    try:
        ro = await rzp("POST", "/orders", json={"amount": total * 100, "currency": "INR", "receipt": co["id"][:40],
                                                "notes": {"checkout_id": co["id"]}})
    except Exception:
        await release(lines)
        await db.checkouts.update_one({"id": co["id"]}, {"$set": {"status": "gateway_failed"}})
        raise
    await db.checkouts.update_one({"id": co["id"]}, {"$set": {"status": "pending", "razorpay_order_id": ro["id"]}})
    co.update(status="pending", razorpay_order_id=ro["id"])
    await db.payment_events.insert_one({"id": new_id(), "event": "initiated", "checkout_id": co["id"], "amount": total,
                                        "at": now_iso()})
    return public_checkout(co)


def public_checkout(co: dict) -> dict:
    return {"checkout_id": co["id"], "razorpay_order_id": co["razorpay_order_id"], "key_id": env("RAZORPAY_KEY_ID"),
            "amount": co["total"] * 100, "currency": "INR", "name": co["customer"]["name"],
            "email": co["customer"]["email"], "phone": co["customer"]["phone"]}


@router.post("/checkout/verify")
async def verify(body: VerifyIn, request: Request):
    rate_limit(request, "verify", 20, 300)
    co = await db.checkouts.find_one({"id": body.checkout_id}, {"_id": 0})
    if not co or co.get("razorpay_order_id") != body.razorpay_order_id or not verify_payment_signature(
            co["razorpay_order_id"], body.razorpay_payment_id, body.razorpay_signature):
        await security_log("payment_signature_invalid", request, checkout_id=body.checkout_id)
        raise HTTPException(400, "Payment verify nahi ho paya. Agar paise kat gaye hain toh 5-7 din mein refund ho jayega.")
    order = await finalize(co, body.razorpay_payment_id, "checkout")
    if not order:
        raise HTTPException(409, "Item sold out ho gaya — aapka payment refund kar diya gaya hai.")
    return {"order_id": order["id"], "short_id": short(order["id"])}


@router.post("/checkout/{checkout_id}/failed")
async def payment_failed(checkout_id: UUID, request: Request):
    rate_limit(request, "payfail", 20, 300)
    co = await db.checkouts.find_one({"id": checkout_id}, {"_id": 0, "id": 1, "customer": 1})
    if co:
        await db.payment_events.insert_one({"id": new_id(), "event": "failed", "checkout_id": checkout_id,
                                            "at": now_iso()})
        if not limiter.hit(f"payfail-alert:{client_ip(request)}", 3, 900):
            await notify_admin("suspicious", "Repeated failed payment attempts from one visitor")
            await security_log("repeated_payment_failures", request)
    return {"ok": True}


@router.post("/checkout/{checkout_id}/cancel")
async def cancel_checkout(checkout_id: UUID, request: Request):
    rate_limit(request, "cocancel", 20, 300)
    co = await db.checkouts.find_one_and_update({"id": checkout_id, "status": "pending"},
                                                {"$set": {"status": "cancelled"}})
    if co:
        await release(co["lines"])
    return {"ok": True}


@router.get("/orders/lookup")
async def order_lookup(request: Request, order: str, email: str):
    rate_limit(request, "lookup", 20, 300)
    q = order.strip().lower()[:36]
    email = email.strip().lower()[:120]
    f = {"id": q} if len(q) == 36 else {"id": {"$regex": f"^{q}"}} if len(q) == 8 and q.isalnum() else None
    o = await db.orders.find_one({**f, "customer.email": email}, {"_id": 0}) if f else None
    if not o:
        await security_log("order_lookup_miss", request)
        raise HTTPException(404, "Order nahi mila. Order ID aur email check kariye.")
    sh = o.get("shipment") or {}
    return {"id": o["id"], "short_id": short(o["id"]), "status": o["status"], "items": o["items"],
            "subtotal": o["subtotal"], "discount": o["discount"], "shipping": o["shipping"], "total": o["total"],
            "estimated_delivery": o["estimated_delivery"], "created_at": o["created_at"],
            "status_history": o["status_history"], "payment_status": o["payment_status"],
            "name": o["customer"]["name"], "city": o["address"]["city"],
            "shipment": {"awb": sh.get("awb"), "courier": sh.get("courier"), "status": sh.get("status"),
                         "tracking": sh.get("tracking", [])[:15]}}


def _too_big(request: Request):
    if int(request.headers.get("content-length") or 0) > 256_000:
        raise HTTPException(413, "Payload too large")


@router.post("/webhooks/razorpay")
async def razorpay_webhook(request: Request, x_razorpay_signature: str | None = Header(None),
                           x_razorpay_event_id: str | None = Header(None)):
    _too_big(request)
    rate_limit(request, "rzp-hook", 300, 60)
    raw = await request.body()
    if len(raw) > 256_000 or not verify_webhook_signature(raw, x_razorpay_signature):
        await security_log("webhook_signature_invalid", request, provider="razorpay")
        raise HTTPException(400, "invalid signature")
    if x_razorpay_event_id:
        try:
            await db.webhook_events.insert_one({"event_id": f"rzp:{x_razorpay_event_id}", "at": now_iso()})
        except Exception:
            return {"ok": True}
    payload = json.loads(raw)
    event = payload.get("event")
    ent = ((payload.get("payload") or {}).get("payment") or {}).get("entity") or {}
    co = await db.checkouts.find_one({"razorpay_order_id": ent.get("order_id")}, {"_id": 0}) if ent.get("order_id") else None
    if co and event in ("payment.captured", "payment.authorized", "order.paid"):
        try:
            await finalize(co, ent["id"], "webhook")
        except HTTPException as exc:
            if exc.status_code < 500:
                return {"ok": True}
            await _retry_later(x_razorpay_event_id)
        except Exception:
            await _retry_later(x_razorpay_event_id)
    elif co and event == "payment.failed":
        await db.payment_events.insert_one({"id": new_id(), "event": "failed", "checkout_id": co["id"],
                                            "source": "webhook", "at": now_iso()})
    elif event and event.startswith("refund."):
        await db.payment_events.insert_one({"id": new_id(), "event": event, "at": now_iso()})
    return {"ok": True}


async def _retry_later(event_id: str | None):
    # Forget the dedupe marker and fail so Razorpay redelivers the webhook.
    if event_id:
        await db.webhook_events.delete_one({"event_id": f"rzp:{event_id}"})
    raise HTTPException(503, "temporary failure")


@router.post("/webhooks/courier-updates")
async def courier_webhook(request: Request, x_api_key: str | None = Header(None)):
    import hmac as _h
    _too_big(request)
    rate_limit(request, "sr-hook", 300, 60)
    token = env("SHIPROCKET_WEBHOOK_TOKEN")
    if not token or not x_api_key or not _h.compare_digest(token, x_api_key):
        await security_log("webhook_signature_invalid", request, provider="shiprocket")
        raise HTTPException(401, "invalid token")
    raw = await request.body()
    if len(raw) > 256_000:
        raise HTTPException(413, "Payload too large")
    p = json.loads(raw or b"{}")
    awb = str(p.get("awb") or "")[:40]
    o = await db.orders.find_one({"shipment.awb": awb}, {"_id": 0}) if awb else None
    if o:
        acts = [{"date": a.get("date"), "status": a.get("activity") or a.get("sr-status-label"),
                 "location": a.get("location")} for a in (p.get("scans") or [])][:30]
        await apply_tracking(o, str(p.get("current_status") or ""), acts or None)
    return {"ok": True}
