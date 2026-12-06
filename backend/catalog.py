import re
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, EmailStr
from starlette.concurrency import run_in_threadpool

from core import (db, CATEGORIES, OCCASIONS, get_settings, rate_limit, honeypot, new_id, now_iso, notify_admin)
from emailer import email_admins
from html import escape
from storage import get_object

router = APIRouter(prefix="/api")


def stock_state(stock: int, low: int) -> dict:
    if stock <= 0:
        return {"state": "out"}
    if stock <= low:
        return {"state": "low", "left": stock}
    return {"state": "in"}


def card(p: dict) -> dict:
    return {k: p.get(k) for k in ("id", "slug", "name", "name_hi", "price", "mrp", "badge", "category",
                                    "occasions", "fabric", "created_at")} | {
        "colors": [{"name": c["name"], "name_hi": c.get("name_hi", ""), "hex": c.get("hex", ""),
                    "images": c.get("images", [])[:2]} for c in p.get("colors", [])],
        "in_stock": any(v.get("stock", 0) > 0 for v in p.get("variants", [])),
    }


PUBLIC = {"is_active": True, "is_deleted": {"$ne": True}}


@router.get("/settings/public")
async def public_settings():
    s = await get_settings()
    return {"whatsapp_number": s["whatsapp_number"], "contact_email": s["contact_email"],
            "free_shipping_above": s["free_shipping_above"], "instagram": "vastra_couture_24"}


@router.get("/products")
async def list_products(
    request: Request,
    category: str | None = Query(None, max_length=40), occasion: str | None = Query(None, max_length=40),
    size: str | None = Query(None, max_length=60), color: str | None = Query(None, max_length=120),
    fabric: str | None = Query(None, max_length=120), q: str | None = Query(None, max_length=60),
    min_price: int | None = Query(None, ge=0, le=10_000_000), max_price: int | None = Query(None, ge=0, le=10_000_000),
    badge: Literal["new", "restocked", "festive"] | None = None, new: bool = False,
    sort: Literal["new", "price_asc", "price_desc", "best"] = "new",
    page: int = Query(1, ge=1, le=500), limit: int = Query(12, ge=1, le=48),
):
    if q:
        rate_limit(request, "search", 60, 60)
    f: dict = dict(PUBLIC)
    if category:
        if category not in CATEGORIES:
            raise HTTPException(404, "Category nahi mili")
        f["category"] = category
    if occasion:
        if occasion not in OCCASIONS:
            raise HTTPException(404, "Occasion nahi mila")
        f["occasions"] = occasion
    if size:
        f["sizes"] = {"$in": [s.strip() for s in size.split(",") if s.strip()][:10]}
    if color:
        f["colors.name"] = {"$in": [c.strip() for c in color.split(",") if c.strip()][:10]}
    if fabric:
        f["fabric"] = {"$in": [x.strip() for x in fabric.split(",") if x.strip()][:10]}
    if min_price is not None or max_price is not None:
        f["price"] = {**({"$gte": min_price} if min_price is not None else {}),
                      **({"$lte": max_price} if max_price is not None else {})}
    if badge:
        f["badge"] = badge
    if new:
        f["badge"] = "new"
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        f["$or"] = [{"name": rx}, {"name_hi": rx}, {"fabric": rx}, {"category": rx}]
    order = {"new": [("created_at", -1)], "price_asc": [("price", 1)], "price_desc": [("price", -1)],
             "best": [("sold_count", -1), ("created_at", -1)]}[sort]
    if badge == "restocked":
        order = [("restocked_at", -1)]
    total = await db.products.count_documents(f)
    docs = await db.products.find(f, {"_id": 0}).sort(order).skip((page - 1) * limit).limit(limit).to_list(limit)
    return {"items": [card(p) for p in docs], "total": total, "page": page, "pages": max(1, -(-total // limit))}


@router.get("/products/facets")
async def facets():
    colors = await db.products.distinct("colors.name", PUBLIC)
    fabrics = await db.products.distinct("fabric", PUBLIC)
    sizes = await db.products.distinct("sizes", PUBLIC)
    agg = await db.products.aggregate([{"$match": PUBLIC}, {"$group": {"_id": None, "min": {"$min": "$price"},
                                                                       "max": {"$max": "$price"}}}]).to_list(1)
    order = ["XS", "S", "M", "L", "XL", "XXL", "3XL", "Free Size"]
    return {"colors": sorted(c for c in colors if c), "fabrics": sorted(x for x in fabrics if x),
            "sizes": sorted(sizes, key=lambda s: order.index(s) if s in order else 99),
            "price": {"min": agg[0]["min"] if agg else 0, "max": agg[0]["max"] if agg else 0}}


@router.get("/products/{slug}")
async def product_detail(slug: str):
    p = await db.products.find_one({**PUBLIC, "slug": slug[:120]}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Yeh product nahi mila")
    low = (await get_settings())["low_stock_threshold"]
    variants = [{"id": v["id"], "color": v["color"], "size": v["size"], **stock_state(v.get("stock", 0), low)}
                for v in p.get("variants", [])]
    matching = []
    if p.get("matching_ids"):
        m = await db.products.find({**PUBLIC, "id": {"$in": p["matching_ids"][:8]}}, {"_id": 0}).to_list(8)
        matching = [card(x) for x in m]
    if len(matching) < 4:
        extra = await db.products.find({**PUBLIC, "id": {"$nin": [p["id"]] + [x["id"] for x in matching]},
                                        "$or": [{"category": "dupattas"}, {"category": p["category"]}]},
                                       {"_id": 0}).limit(4 - len(matching)).to_list(4)
        matching += [card(x) for x in extra]
    keep = ("id", "slug", "name", "name_hi", "description", "description_hi", "fabric", "fabric_hi", "care",
            "care_hi", "price", "mrp", "badge", "category", "occasions", "sizes", "colors")
    return {**{k: p.get(k) for k in keep}, "variants": variants, "matching": matching}


@router.get("/media/{media_id}")
async def media(media_id: str):
    rec = await db.media.find_one({"id": media_id[:40], "is_deleted": False}, {"_id": 0})
    if not rec:
        raise HTTPException(404, "Image nahi mili")
    try:
        data, _ = await run_in_threadpool(get_object, rec["storage_path"])
    except Exception:
        raise HTTPException(503, "Image abhi load nahi ho payi")
    return Response(content=data, media_type=rec["content_type"],
                    headers={"Cache-Control": "public, max-age=31536000, immutable"})


class ContactIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    phone: str = Field("", max_length=15, pattern=r"^[0-9+\- ]*$")
    message: str = Field(min_length=5, max_length=2000)
    website: str = ""


@router.post("/contact")
async def contact(body: ContactIn, request: Request):
    honeypot(body.website)
    rate_limit(request, "contact", 5, 600)
    doc = {"id": new_id(), **body.model_dump(exclude={"website"}), "email": body.email.lower(), "at": now_iso()}
    await db.contact_messages.insert_one(doc)
    await notify_admin("contact", f"New message from {body.name}", doc["id"])
    await email_admins("New contact message", "Naya message aaya hai",
                       f"<p><b>{escape(body.name)}</b> ({escape(body.email)})</p><p>{escape(body.message)}</p>")
    return {"ok": True}


class NewsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    website: str = ""


@router.post("/newsletter")
async def newsletter(body: NewsIn, request: Request):
    honeypot(body.website)
    rate_limit(request, "newsletter", 5, 600)
    await db.newsletter.update_one({"email": body.email.lower()},
                                   {"$setOnInsert": {"id": new_id(), "email": body.email.lower(), "at": now_iso()}},
                                   upsert=True)
    return {"ok": True}
