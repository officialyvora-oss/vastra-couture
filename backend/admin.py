import io
import re
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from PIL import Image
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from starlette.concurrency import run_in_threadpool

from admin_auth import require_admin
from core import (db, audit, new_id, now_iso, get_settings, SETTINGS_DEFAULTS, category_slugs, OCCASIONS, product_lock,
                  security_log)
from integrations import rzp_refund, sr, shiprocket_ready, razorpay_ready
from orders_service import push_shipment, shipment_alert, set_status, release, apply_tracking, low_stock_check, short
from storage import APP_NAME, put_object

router = APIRouter(prefix="/api/admin", dependencies=[Depends(require_admin)])
S = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
LongS = Annotated[str, StringConstraints(strip_whitespace=True, max_length=5000)]
SIZES = ["XS", "S", "M", "L", "XL", "XXL", "3XL", "Free Size"]


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:80] or "product"


# ---------- Dashboard ----------
@router.get("/dashboard")
async def dashboard():
    paid = {"payment_status": {"$in": ["paid", "partially_refunded", "refunded"]}}
    agg = await db.orders.aggregate([{"$match": paid}, {"$group": {
        "_id": None, "orders": {"$sum": 1}, "revenue": {"$sum": "$total"}, "refunded": {"$sum": "$refunded_amount"}}}]).to_list(1)
    best = await db.orders.aggregate([{"$match": paid}, {"$unwind": "$items"}, {"$group": {
        "_id": "$items.product_id", "name": {"$first": "$items.name"}, "qty": {"$sum": "$items.qty"},
        "revenue": {"$sum": "$items.line_total"}}}, {"$sort": {"qty": -1}}, {"$limit": 5}]).to_list(5)
    low = (await get_settings())["low_stock_threshold"]
    lows = []
    async for p in db.products.find({"is_deleted": {"$ne": True}, "variants.stock": {"$lte": low}}, {"_id": 0}).limit(30):
        lows += [{"product_id": p["id"], "name": p["name"], "color": v["color"], "size": v["size"], "stock": v["stock"]}
                 for v in p["variants"] if v["stock"] <= low]
    status_counts = {d["_id"]: d["n"] for d in await db.orders.aggregate(
        [{"$group": {"_id": "$status", "n": {"$sum": 1}}}]).to_list(20)}
    recent = await db.orders.find({}, {"_id": 0, "id": 1, "customer.name": 1, "total": 1, "status": 1,
                                       "created_at": 1}).sort("created_at", -1).limit(6).to_list(6)
    a = agg[0] if agg else {"orders": 0, "revenue": 0, "refunded": 0}
    return {"total_orders": a["orders"], "revenue": a["revenue"] - a["refunded"], "refunded": a["refunded"],
            "best_sellers": best, "low_stock": lows[:30], "status_counts": status_counts, "recent": recent,
            "products": await db.products.count_documents({"is_deleted": {"$ne": True}}),
            "unread": await db.notifications.count_documents({"read": False}),
            "integrations": {"razorpay": razorpay_ready(), "shiprocket": shiprocket_ready()}}


@router.get("/notifications")
async def notifications(page: int = Query(1, ge=1, le=200)):
    items = await db.notifications.find({}, {"_id": 0}).sort("at", -1).skip((page - 1) * 30).limit(30).to_list(30)
    return {"items": items, "unread": await db.notifications.count_documents({"read": False})}


@router.post("/notifications/read")
async def notifications_read():
    await db.notifications.update_many({"read": False}, {"$set": {"read": True}})
    return {"ok": True}


# ---------- Media ----------
@router.post("/media")
async def upload_media(file: UploadFile = File(...), admin: dict = Depends(require_admin)):
    data = await file.read(8 * 1024 * 1024 + 1)
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(413, "Image 8 MB se chhoti honi chahiye.")
    try:
        img = Image.open(io.BytesIO(data))
        if img.format not in ("JPEG", "PNG", "WEBP"):
            raise ValueError
        img.load()
    except Exception:
        raise HTTPException(415, "Sirf JPG, PNG ya WEBP images allowed hain.")
    img = img.convert("RGB")
    img.thumbnail((1400, 1400))
    out = io.BytesIO()
    img.save(out, "WEBP", quality=82, method=4)
    mid = new_id()
    path = f"{APP_NAME}/products/{mid}.webp"
    try:
        res = await run_in_threadpool(put_object, path, out.getvalue(), "image/webp")
    except Exception:
        raise HTTPException(503, "Image upload abhi nahi ho paya. Please try again.")
    await db.media.insert_one({"id": mid, "storage_path": res["path"], "content_type": "image/webp",
                               "original_filename": (file.filename or "")[:120], "size": res.get("size"),
                               "is_deleted": False, "uploaded_by": admin["id"], "created_at": now_iso()})
    await audit(admin, "media.upload", mid)
    return {"id": mid}


# ---------- Products ----------
class ColorIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
    name_hi: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] = ""
    hex: Annotated[str, StringConstraints(pattern=r"^#[0-9A-Fa-f]{6}$")] = "#C59B27"
    images: list[Annotated[str, StringConstraints(pattern=r"^[0-9a-f\-]{36}$")]] = Field(default_factory=list, max_length=8)


class VariantIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str | None = Field(None, max_length=36)
    color: str = Field(max_length=40)
    size: Literal["XS", "S", "M", "L", "XL", "XXL", "3XL", "Free Size"]
    stock: int = Field(ge=0, le=100000)
    stock_from: int | None = Field(None, ge=0, le=100000)


class ProductIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    name_hi: S = ""
    description: LongS = ""
    description_hi: LongS = ""
    fabric: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] = ""
    fabric_hi: S = ""
    care: LongS = ""
    care_hi: LongS = ""
    category: str
    occasions: list[str] = Field(default_factory=list, max_length=3)
    price: int = Field(ge=1, le=1_000_000)
    mrp: int | None = Field(None, ge=0, le=1_000_000)
    badge: Literal["", "new", "restocked", "festive"] = ""
    weight_kg: float = Field(0.5, gt=0, le=20)
    is_active: bool = True
    show_size_guide: bool = True
    colors: list[ColorIn] = Field(min_length=1, max_length=12)
    variants: list[VariantIn] = Field(min_length=1, max_length=120)
    matching_ids: list[Annotated[str, StringConstraints(max_length=36)]] = Field(default_factory=list, max_length=8)


async def _validate(body: ProductIn) -> dict:
    if body.category not in await category_slugs():
        raise HTTPException(422, "Category select karein.")
    if any(o not in OCCASIONS for o in body.occasions):
        raise HTTPException(422, "Occasion sahi nahi hai.")
    if body.mrp and body.mrp < body.price:
        raise HTTPException(422, "MRP price se kam nahi ho sakta.")
    names = [c.name for c in body.colors]
    if len(set(names)) != len(names):
        raise HTTPException(422, "Har colour ka naam alag hona chahiye.")
    combos = set()
    for v in body.variants:
        if v.color not in names:
            raise HTTPException(422, f"Variant colour '{v.color}' colours list mein nahi hai.")
        if (v.color, v.size) in combos:
            raise HTTPException(422, f"{v.color} / {v.size} do baar add hua hai.")
        combos.add((v.color, v.size))
    d = body.model_dump()
    d["sizes"] = sorted({v.size for v in body.variants}, key=SIZES.index)
    return d


async def _check_media(d: dict):
    ids = [i for c in d["colors"] for i in c["images"]]
    if ids and await db.media.count_documents({"id": {"$in": ids}, "is_deleted": False}) != len(set(ids)):
        raise HTTPException(422, "Kuch images upload nahi hui thi. Please re-upload.")


@router.get("/products")
async def admin_products(q: str = Query("", max_length=60), page: int = Query(1, ge=1, le=500),
                         category: str = Query("", max_length=40)):
    f: dict = {"is_deleted": {"$ne": True}}
    if q:
        f["name"] = {"$regex": re.escape(q), "$options": "i"}
    if category:
        f["category"] = category
    total = await db.products.count_documents(f)
    items = await db.products.find(f, {"_id": 0}).sort("created_at", -1).skip((page - 1) * 20).limit(20).to_list(20)
    return {"items": items, "total": total, "pages": max(1, -(-total // 20))}


@router.get("/products/{pid}")
async def admin_product(pid: str):
    p = await db.products.find_one({"id": pid[:36], "is_deleted": {"$ne": True}}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Product nahi mila")
    return p


@router.post("/products")
async def create_product(body: ProductIn, admin: dict = Depends(require_admin)):
    d = await _validate(body)
    await _check_media(d)
    for v in d["variants"]:
        v["id"] = new_id()
        v.pop("stock_from", None)
    base, slug, n = slugify(body.name), slugify(body.name), 1
    while await db.products.find_one({"slug": slug}):
        n += 1
        slug = f"{base}-{n}"
    doc = {**d, "id": new_id(), "slug": slug, "sold_count": 0, "is_deleted": False,
           "created_at": now_iso(), "updated_at": now_iso(), "restocked_at": now_iso()}
    await db.products.insert_one(doc.copy())
    await audit(admin, "product.create", doc["id"], {"name": doc["name"]})
    return doc


@router.put("/products/{pid}")
async def update_product(pid: str, body: ProductIn, admin: dict = Depends(require_admin)):
    d = await _validate(body)
    await _check_media(d)
    async with product_lock(pid):
        cur = await db.products.find_one({"id": pid, "is_deleted": {"$ne": True}}, {"_id": 0})
        if not cur:
            raise HTTPException(404, "Product nahi mila")
        old = {v["id"]: v for v in cur["variants"]}
        restocked = False
        for v in d["variants"]:
            base_stock = v.pop("stock_from", None)
            if not v.get("id") or v["id"] not in old:
                v["id"] = new_id()
                continue
            live = old[v["id"]]["stock"]
            if base_stock is not None:
                v["stock"] = max(0, live + (v["stock"] - base_stock))
            if live == 0 and v["stock"] > 0:
                restocked = True
        upd = {**d, "updated_at": now_iso(), **({"restocked_at": now_iso()} if restocked else {})}
        await db.products.update_one({"id": pid}, {"$set": upd})
    await audit(admin, "product.update", pid, {"name": d["name"]})
    return await db.products.find_one({"id": pid}, {"_id": 0})


@router.delete("/products/{pid}")
async def delete_product(pid: str, admin: dict = Depends(require_admin)):
    r = await db.products.update_one({"id": pid[:36]}, {"$set": {"is_deleted": True, "is_active": False,
                                                                 "slug": f"deleted-{pid}", "deleted_at": now_iso()}})
    if not r.matched_count:
        raise HTTPException(404, "Product nahi mila")
    await audit(admin, "product.delete", pid)
    return {"ok": True}


class StockIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    variant_id: str = Field(max_length=36)
    stock: int = Field(ge=0, le=100000)


@router.patch("/products/{pid}/stock")
async def update_stock(pid: str, body: StockIn, admin: dict = Depends(require_admin)):
    async with product_lock(pid):
        p = await db.products.find_one({"id": pid, "variants.id": body.variant_id}, {"_id": 0})
        if not p:
            raise HTTPException(404, "Variant nahi mila")
        prev = next(v["stock"] for v in p["variants"] if v["id"] == body.variant_id)
        extra = {"restocked_at": now_iso()} if prev == 0 and body.stock > 0 else {}
        await db.products.update_one({"id": pid, "variants.id": body.variant_id},
                                     {"$set": {"variants.$.stock": body.stock, "updated_at": now_iso(), **extra}})
    await audit(admin, "stock.update", pid, {"variant_id": body.variant_id, "from": prev, "to": body.stock})
    await low_stock_check([pid])
    return {"ok": True}


# ---------- Orders ----------
@router.get("/orders")
async def admin_orders(status: str = Query("", max_length=30), q: str = Query("", max_length=60),
                       page: int = Query(1, ge=1, le=1000)):
    f: dict = {}
    if status:
        f["status"] = status
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        f["$or"] = [{"id": rx}, {"customer.email": rx}, {"customer.name": rx}, {"customer.phone": rx}]
    total = await db.orders.count_documents(f)
    items = await db.orders.find(f, {"_id": 0}).sort("created_at", -1).skip((page - 1) * 20).limit(20).to_list(20)
    return {"items": items, "total": total, "pages": max(1, -(-total // 20))}


async def _order(oid: str) -> dict:
    o = await db.orders.find_one({"id": oid[:36]}, {"_id": 0})
    if not o:
        raise HTTPException(404, "Order nahi mila")
    return o


@router.get("/orders/{oid}")
async def admin_order(oid: str):
    return await _order(oid)


class StatusIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["packed", "shipped", "out_for_delivery", "delivered", "cancelled"]
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""


@router.post("/orders/{oid}/status")
async def order_status(oid: str, body: StatusIn, admin: dict = Depends(require_admin)):
    o = await _order(oid)
    if body.status == "cancelled":
        if o["status"] in ("shipped", "out_for_delivery", "delivered"):
            raise HTTPException(409, "Shipped order cancel nahi ho sakta.")
        r = await db.orders.update_one({"id": oid, "status": {"$ne": "cancelled"}, "stock_released": {"$ne": True}},
                                       {"$set": {"stock_released": True}})
        if r.modified_count:
            await release(o["items"])
    if not await set_status(oid, body.status, body.note or f"Updated by admin"):
        raise HTTPException(409, "Yeh status change possible nahi hai.")
    await audit(admin, "order.status", oid, {"to": body.status})
    if body.status == "packed" and shiprocket_ready():
        try:
            sh = await push_shipment(oid)
            await audit(admin, "order.push_shipment", oid)
            if not sh.get("awb"):
                await shipment_alert(oid, "Order reached Shiprocket but no courier/AWB was assigned.")
                return {"ok": True, "warning": "Status updated, lekin courier/AWB abhi assign nahi hua. Order page se 'Assign AWB' try karein."}
        except HTTPException as e:
            await shipment_alert(oid, f"Could not send order to Shiprocket: {e.detail}")
            return {"ok": True, "warning": f"Status updated, lekin shipment push nahi hua: {e.detail}"}
    return {"ok": True}


@router.post("/orders/{oid}/push-shipment")
async def order_push(oid: str, admin: dict = Depends(require_admin)):
    try:
        sh = await push_shipment(oid)
    except HTTPException as e:
        await shipment_alert(oid, f"Could not send order to Shiprocket: {e.detail}")
        raise
    if not sh.get("awb"):
        await shipment_alert(oid, "Order reached Shiprocket but no courier/AWB was assigned.")
    await audit(admin, "order.push_shipment", oid, {"awb": sh.get("awb")})
    return sh


@router.post("/orders/{oid}/refresh-tracking")
async def order_track(oid: str, admin: dict = Depends(require_admin)):
    o = await _order(oid)
    awb = (o.get("shipment") or {}).get("awb")
    if not awb:
        raise HTTPException(409, "Is order ka AWB abhi generate nahi hua.")
    data = await sr("GET", f"/courier/track/awb/{awb}")
    td = data.get("tracking_data") or {}
    track = (td.get("shipment_track") or [{}])[0]
    acts = [{"date": a.get("date"), "status": a.get("activity") or a.get("sr-status-label"), "location": a.get("location")}
            for a in td.get("shipment_track_activities") or []]
    await apply_tracking(o, str(track.get("current_status") or ""), acts)
    await audit(admin, "order.refresh_tracking", oid)
    return await _order(oid)


class RefundIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    amount: int = Field(ge=1, le=10_000_000)
    reason: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""


@router.post("/orders/{oid}/refund")
async def order_refund(oid: str, body: RefundIn, admin: dict = Depends(require_admin)):
    o = await _order(oid)
    remaining = o["total"] - o.get("refunded_amount", 0)
    if body.amount > remaining:
        raise HTTPException(422, f"Refund ₹{remaining} se zyada nahi ho sakta.")
    lock = await db.orders.update_one({"id": oid, "refund_lock": {"$ne": True}}, {"$set": {"refund_lock": True}})
    if not lock.modified_count:
        raise HTTPException(409, "Ek refund already process ho raha hai.")
    try:
        n = len(o.get("refunds", []))
        res = await rzp_refund(o["razorpay_payment_id"], body.amount * 100, f"refund-{oid}-{n}")
        new_total = o.get("refunded_amount", 0) + body.amount
        await db.orders.update_one({"id": oid}, {
            "$push": {"refunds": {"id": res.get("id"), "amount": body.amount, "reason": body.reason, "at": now_iso(),
                                  "by": admin["email"], "status": res.get("status")}},
            "$set": {"refunded_amount": new_total,
                     "payment_status": "refunded" if new_total >= o["total"] else "partially_refunded"}})
        await db.payment_events.insert_one({"id": new_id(), "event": "refunded", "order_id": oid,
                                            "amount": body.amount, "at": now_iso()})
    finally:
        await db.orders.update_one({"id": oid}, {"$set": {"refund_lock": False}})
    await audit(admin, "order.refund", oid, {"amount": body.amount})
    return await _order(oid)


# ---------- Coupons ----------
class CouponIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Z0-9]{3,20}$")]
    type: Literal["percent", "flat"]
    value: int = Field(ge=1, le=100000)
    min_order: int = Field(0, ge=0, le=1_000_000)
    max_discount: int = Field(0, ge=0, le=1_000_000)
    usage_limit: int = Field(0, ge=0, le=1_000_000)
    expires_at: Annotated[str, StringConstraints(max_length=40)] = ""
    active: bool = True


@router.get("/coupons")
async def coupons():
    return await db.coupons.find({"deleted": {"$ne": True}}, {"_id": 0}).sort("created_at", -1).to_list(200)


@router.post("/coupons")
async def create_coupon(body: CouponIn, admin: dict = Depends(require_admin)):
    if body.type == "percent" and body.value > 90:
        raise HTTPException(422, "Percent discount 90% se zyada nahi ho sakta.")
    if await db.coupons.find_one({"code": body.code}):
        raise HTTPException(409, "Yeh code pehle se hai.")
    doc = {**body.model_dump(), "id": new_id(), "used_count": 0, "created_at": now_iso()}
    await db.coupons.insert_one(doc.copy())
    await audit(admin, "coupon.create", body.code)
    return doc


class CouponToggle(BaseModel):
    model_config = ConfigDict(extra="forbid")
    active: bool


@router.patch("/coupons/{code}")
async def toggle_coupon(code: str, body: CouponToggle, admin: dict = Depends(require_admin)):
    r = await db.coupons.update_one({"code": code.upper()[:20]}, {"$set": {"active": body.active}})
    if not r.matched_count:
        raise HTTPException(404, "Coupon nahi mila")
    await audit(admin, "coupon.toggle", code, {"active": body.active})
    return {"ok": True}


@router.delete("/coupons/{code}")
async def delete_coupon(code: str, admin: dict = Depends(require_admin)):
    await db.coupons.update_one({"code": code.upper()[:20]}, {"$set": {"active": False, "deleted": True}})
    await audit(admin, "coupon.delete", code)
    return {"ok": True}


# ---------- Customers ----------
@router.get("/customers")
async def customers(page: int = Query(1, ge=1, le=1000), q: str = Query("", max_length=60)):
    match: dict = {"customer.email": {"$ne": "deleted"}}
    if q:
        match["customer.email"] = {"$regex": re.escape(q), "$options": "i"}
    pipe = [{"$match": match}, {"$sort": {"created_at": -1}},
            {"$group": {"_id": "$customer.email", "name": {"$first": "$customer.name"}, "phone": {"$first": "$customer.phone"},
                        "orders": {"$sum": 1}, "spent": {"$sum": "$total"}, "last_order": {"$first": "$created_at"}}},
            {"$sort": {"last_order": -1}}, {"$skip": (page - 1) * 20}, {"$limit": 20}]
    return {"items": await db.orders.aggregate(pipe).to_list(20)}


class PurgeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=120)]


@router.post("/customers/purge")
async def purge_customer(body: PurgeIn, admin: dict = Depends(require_admin)):
    anon = {"customer": {"name": "Deleted customer", "email": "deleted", "phone": "0000000000"},
            "address": {"line1": "removed", "line2": "", "landmark": "", "city": "removed", "state": "", "pincode": "000000"}}
    r = await db.orders.update_many({"customer.email": body.email}, {"$set": {**anon, "pii_purged_at": now_iso()}})
    await db.checkouts.update_many({"customer.email": body.email}, {"$set": anon})
    await db.coupon_redemptions.update_many({"email": body.email}, {"$set": {"email": f"purged-{new_id()}"}})
    await db.contact_messages.delete_many({"email": body.email})
    await db.newsletter.delete_many({"email": body.email})
    await audit(admin, "customer.purge", "", {"orders": r.modified_count})
    return {"ok": True, "orders_anonymised": r.modified_count}


# ---------- Logs, messages, settings ----------
@router.get("/logs")
async def logs(kind: Literal["audit", "security", "payment"] = "audit", page: int = Query(1, ge=1, le=1000)):
    coll = {"audit": db.audit_logs, "security": db.security_logs, "payment": db.payment_events}[kind]
    items = await coll.find({}, {"_id": 0}).sort("at", -1).skip((page - 1) * 50).limit(50).to_list(50)
    return {"items": items}


@router.get("/messages")
async def messages(page: int = Query(1, ge=1, le=1000)):
    return {"items": await db.contact_messages.find({}, {"_id": 0}).sort("at", -1).skip((page - 1) * 30).limit(30).to_list(30)}


# ---------- Categories ----------
class CategoryIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=40)]
    sort: int = Field(0, ge=0, le=999)
    active: bool = True


@router.get("/categories")
async def admin_categories():
    cats = await db.categories.find({"deleted": {"$ne": True}}, {"_id": 0}).sort("sort", 1).to_list(100)
    for c in cats:
        c["products"] = await db.products.count_documents({"category": c["slug"], "is_deleted": {"$ne": True}})
    return cats


@router.post("/categories")
async def create_category(body: CategoryIn, admin: dict = Depends(require_admin)):
    slug = slugify(body.name)
    if await db.categories.find_one({"slug": slug}):
        raise HTTPException(409, "Is naam ki category pehle se hai.")
    doc = {"id": new_id(), "slug": slug, **body.model_dump(), "created_at": now_iso()}
    await db.categories.insert_one(doc.copy())
    await audit(admin, "category.create", slug)
    return doc


@router.put("/categories/{slug}")
async def update_category(slug: str, body: CategoryIn, admin: dict = Depends(require_admin)):
    r = await db.categories.update_one({"slug": slug[:80], "deleted": {"$ne": True}}, {"$set": body.model_dump()})
    if not r.matched_count:
        raise HTTPException(404, "Category nahi mili")
    await audit(admin, "category.update", slug, body.model_dump())
    return {"ok": True}


@router.delete("/categories/{slug}")
async def delete_category(slug: str, admin: dict = Depends(require_admin)):
    if await db.products.count_documents({"category": slug[:80], "is_deleted": {"$ne": True}}):
        raise HTTPException(409, "Is category mein products hain. Pehle unhe doosri category mein move kariye.")
    await db.categories.update_one({"slug": slug[:80]}, {"$set": {"deleted": True, "active": False,
                                                                  "slug": f"deleted-{new_id()[:8]}-{slug[:60]}"}})
    await audit(admin, "category.delete", slug)
    return {"ok": True}


# ---------- Reviews ----------
@router.get("/reviews")
async def admin_reviews(status: Literal["pending", "approved", "hidden"] = "pending", page: int = Query(1, ge=1, le=1000)):
    items = await db.reviews.find({"status": status}, {"_id": 0, "ip": 0}).sort("at", -1) \
        .skip((page - 1) * 30).limit(30).to_list(30)
    return {"items": items, "pending": await db.reviews.count_documents({"status": "pending"})}


class ReviewStatusIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["approved", "hidden", "deleted"]


@router.patch("/reviews/{rid}")
async def moderate_review(rid: str, body: ReviewStatusIn, admin: dict = Depends(require_admin)):
    r = await db.reviews.update_one({"id": rid[:36]}, {"$set": {"status": body.status, "moderated_at": now_iso()}})
    if not r.matched_count:
        raise HTTPException(404, "Review nahi mila")
    await audit(admin, f"review.{body.status}", rid)
    return {"ok": True}


class SizeGuideIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: bool = False
    columns: list[Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)]] = Field(default_factory=list, max_length=10)
    rows: list[list[Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)]]] = Field(default_factory=list, max_length=30)
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] = ""


class SettingsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    whatsapp_number: Annotated[str, StringConstraints(pattern=r"^(91[6-9][0-9]{9})?$")] = ""
    contact_email: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    pickup_pincode: Annotated[str, StringConstraints(pattern=r"^([1-9][0-9]{5})?$")] = ""
    pickup_location: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] = "Primary"
    free_shipping_above: int = Field(0, ge=0, le=1_000_000)
    low_stock_threshold: int = Field(3, ge=0, le=100)
    dispatch_days: int = Field(2, ge=0, le=30)
    hero_image: Annotated[str, StringConstraints(pattern=r"^([0-9a-f\-]{36})?$")] = ""
    store_address: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    store_hours: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    size_guide: SizeGuideIn = Field(default_factory=SizeGuideIn)


@router.get("/settings")
async def get_store_settings():
    return await get_settings()


@router.put("/settings")
async def put_store_settings(body: SettingsIn, admin: dict = Depends(require_admin)):
    await db.settings.update_one({"key": "store"}, {"$set": {"key": "store", **body.model_dump()}}, upsert=True)
    await audit(admin, "settings.update", "store", body.model_dump())
    return await get_settings()
