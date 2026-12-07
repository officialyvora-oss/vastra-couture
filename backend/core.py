import os
import re
import uuid
import asyncio
import logging
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from fastapi import HTTPException, Request
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent / ".env")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]
logger = logging.getLogger("vastra")

BRAND = "Vastra Couture"
DEFAULT_CATEGORIES = [("kurtas", "Kurtas"), ("kurti-sets", "Kurti Sets"), ("sharara-gharara", "Sharara & Gharara"),
                      ("dupattas", "Dupattas"), ("festive-wear", "Festive Wear")]
OCCASIONS = ["festive", "wedding", "everyday"]
BADGES = ["", "new", "restocked", "festive"]
ORDER_STATUSES = ["confirmed", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"]

SETTINGS_DEFAULTS = {
    "whatsapp_number": "",
    "contact_email": "vastracouture1994@gmail.com",
    "pickup_pincode": "",
    "pickup_location": "Primary",
    "free_shipping_above": 0,
    "low_stock_threshold": 3,
    "dispatch_days": 2,
    "hero_image": "",
    "store_address": "G-24, Ashima Arka Building, Ph-2, near Pebbal Bay, Ruchi Lifescape, Jatkhedi, Bhopal, Madhya Pradesh 462026",
    "store_hours": "",
    "size_guide": {"enabled": False, "columns": [], "rows": [], "note": ""},
}


def now() -> datetime:
    return datetime.now(timezone.utc)


def now_iso() -> str:
    return now().isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


def env(name: str) -> str:
    return (os.environ.get(name) or "").strip()


def admin_emails() -> list[str]:
    return [e.strip().lower() for e in env("ADMIN_EMAILS").split(",") if e.strip()]


def client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def mask_email(e: str | None) -> str:
    if not e or "@" not in e:
        return "***"
    name, dom = e.split("@", 1)
    return f"{name[:2]}***@{dom}"


def mask_phone(p: str | None) -> str:
    return f"******{p[-4:]}" if p and len(p) >= 4 else "***"


class RateLimiter:
    def __init__(self):
        self.hits: dict[str, deque] = defaultdict(deque)

    def hit(self, key: str, limit: int, window: int) -> bool:
        t = time.monotonic()
        q = self.hits[key]
        while q and q[0] < t - window:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(t)
        return True


limiter = RateLimiter()


def rate_limit(request: Request, name: str, limit: int, window: int):
    if not limiter.hit(f"{name}:{client_ip(request)}", limit, window):
        raise HTTPException(429, "Thoda ruk jaiye — too many requests. Please try again in a few minutes.")


HEADLESS_RE = re.compile(r"HeadlessChrome|PhantomJS|puppeteer|playwright|selenium|python-requests|curl/", re.I)


def block_bots(request: Request):
    if env("BOT_BLOCK_HEADLESS").lower() == "true" and HEADLESS_RE.search(request.headers.get("user-agent", "")):
        raise HTTPException(403, "Request blocked. Please use a regular browser.")


def honeypot(value: str | None):
    if value:
        raise HTTPException(400, "Kuch gadbad lag rahi hai — please refresh and try again.")


async def security_log(event: str, request: Request | None = None, **data):
    doc = {"id": new_id(), "event": event, "at": now_iso(), **data}
    if request is not None:
        doc["ip"] = client_ip(request)
        doc["ua"] = request.headers.get("user-agent", "")[:200]
    await db.security_logs.insert_one(doc)
    logger.info("security event=%s", event)


async def audit(admin: dict, action: str, target: str = "", details: dict | None = None):
    await db.audit_logs.insert_one({
        "id": new_id(), "admin_id": admin["id"], "admin_email": admin["email"],
        "action": action, "target": target, "details": details or {}, "at": now_iso(),
    })


async def notify_admin(kind: str, message: str, ref: str = ""):
    await db.notifications.insert_one({"id": new_id(), "kind": kind, "message": message, "ref": ref,
                                       "read": False, "at": now_iso()})


async def get_settings() -> dict:
    doc = await db.settings.find_one({"key": "store"}, {"_id": 0}) or {}
    return {**SETTINGS_DEFAULTS, **{k: v for k, v in doc.items() if k in SETTINGS_DEFAULTS}}


async def category_slugs() -> list[str]:
    return [c["slug"] for c in await db.categories.find({"deleted": {"$ne": True}}, {"_id": 0, "slug": 1}).to_list(100)]


async def seed_categories():
    if await db.categories.count_documents({}) == 0:
        await db.categories.insert_many([{"id": new_id(), "slug": s, "name": n, "sort": i, "active": True,
                                          "created_at": now_iso()} for i, (s, n) in enumerate(DEFAULT_CATEGORIES)])


_product_locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)


def product_lock(pid: str) -> asyncio.Lock:
    return _product_locks[pid]


INDEXES = {
    "products": [IndexModel([("id", ASCENDING)], unique=True), IndexModel([("slug", ASCENDING)], unique=True),
                 IndexModel([("category", ASCENDING)]), IndexModel([("created_at", DESCENDING)])],
    "orders": [IndexModel([("id", ASCENDING)], unique=True), IndexModel([("checkout_id", ASCENDING)], unique=True),
               IndexModel([("customer.email", ASCENDING)]), IndexModel([("created_at", DESCENDING)]),
               IndexModel([("shipment.awb", ASCENDING)])],
    "checkouts": [IndexModel([("id", ASCENDING)], unique=True),
                  IndexModel([("idempotency_key", ASCENDING)], unique=True),
                  IndexModel([("razorpay_order_id", ASCENDING)], unique=True, sparse=True),
                  IndexModel([("status", ASCENDING), ("expires_at", ASCENDING)])],
    "admins": [IndexModel([("id", ASCENDING)], unique=True), IndexModel([("email", ASCENDING)], unique=True)],
    "admin_sessions": [IndexModel([("token_hash", ASCENDING)], unique=True),
                       IndexModel([("expires_at_dt", ASCENDING)], expireAfterSeconds=0)],
    "admin_tokens": [IndexModel([("token_hash", ASCENDING)], unique=True),
                     IndexModel([("expires_at_dt", ASCENDING)], expireAfterSeconds=3600)],
    "coupons": [IndexModel([("code", ASCENDING)], unique=True)],
    "coupon_redemptions": [IndexModel([("code", ASCENDING), ("email", ASCENDING)], unique=True),
                           IndexModel([("code", ASCENDING), ("phone", ASCENDING)], unique=True)],
    "webhook_events": [IndexModel([("event_id", ASCENDING)], unique=True)],
    "media": [IndexModel([("id", ASCENDING)], unique=True)],
    "audit_logs": [IndexModel([("at", DESCENDING)])],
    "security_logs": [IndexModel([("at", DESCENDING)]), IndexModel([("event", ASCENDING)])],
    "notifications": [IndexModel([("at", DESCENDING)])],
    "categories": [IndexModel([("slug", ASCENDING)], unique=True)],
    "reviews": [IndexModel([("id", ASCENDING)], unique=True), IndexModel([("product_id", ASCENDING), ("status", ASCENDING)])],
}


async def ensure_indexes():
    await seed_categories()
    for coll, models in INDEXES.items():
        for m in models:
            try:
                await db[coll].create_indexes([m])
            except Exception as exc:
                logger.error("index %s: %s", coll, exc)
