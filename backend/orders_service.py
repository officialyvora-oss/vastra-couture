import asyncio
from datetime import timedelta
from html import escape

from fastapi import HTTPException

from core import (db, env, logger, new_id, now, now_iso, get_settings, product_lock, notify_admin, security_log)
from emailer import send_email, layout, site_url, email_admins
from integrations import rzp, rzp_refund, sr, sr_rate, shiprocket_ready

STATUS_LABEL = {"confirmed": "Order confirmed", "packed": "Packed with love", "shipped": "Shipped",
                "out_for_delivery": "Out for delivery", "delivered": "Delivered", "cancelled": "Cancelled"}


async def price_items(items: list[dict], strict: bool = True) -> tuple[list[dict], list[dict]]:
    """Server-side pricing and stock check. Returns (lines, problems)."""
    lines, problems = [], []
    for it in items:
        p = await db.products.find_one({"id": it["product_id"], "is_active": True, "is_deleted": {"$ne": True}},
                                       {"_id": 0})
        v = next((x for x in (p or {}).get("variants", []) if x["id"] == it["variant_id"]), None)
        if not p or not v:
            problems.append({"product_id": it["product_id"], "variant_id": it["variant_id"], "reason": "unavailable"})
            continue
        stock = max(0, int(v.get("stock", 0)))
        qty = min(it["qty"], stock)
        if qty <= 0:
            problems.append({"product_id": p["id"], "variant_id": v["id"], "reason": "out_of_stock", "name": p["name"]})
            continue
        if qty < it["qty"]:
            problems.append({"product_id": p["id"], "variant_id": v["id"], "reason": "reduced", "available": stock,
                             "name": p["name"]})
        color = next((c for c in p.get("colors", []) if c["name"] == v["color"]), {})
        lines.append({"product_id": p["id"], "variant_id": v["id"], "slug": p["slug"], "name": p["name"],
                      "name_hi": p.get("name_hi", ""), "color": v["color"], "size": v["size"], "qty": qty,
                      "price": int(p["price"]), "available": stock, "weight_kg": float(p.get("weight_kg") or 0.5),
                      "image": (color.get("images") or [None])[0], "line_total": int(p["price"]) * qty})
    return lines, problems


async def coupon_discount(code: str | None, subtotal: int, email: str | None, phone: str | None) -> tuple[int, str | None]:
    if not code:
        return 0, None
    code = code.strip().upper()
    c = await db.coupons.find_one({"code": code, "active": True}, {"_id": 0})
    if not c:
        raise HTTPException(422, "Yeh coupon code valid nahi hai.")
    if c.get("expires_at") and c["expires_at"] < now_iso():
        raise HTTPException(422, "Yeh coupon expire ho chuka hai.")
    if c.get("usage_limit") and c.get("used_count", 0) >= c["usage_limit"]:
        raise HTTPException(422, "Is coupon ki limit poori ho chuki hai.")
    if subtotal < c.get("min_order", 0):
        raise HTTPException(422, f"Yeh coupon ₹{c['min_order']} se upar ke order par lagta hai.")
    if email or phone:
        used = await db.coupon_redemptions.find_one({"code": code, "$or": [{"email": (email or "").lower()},
                                                                           {"phone": phone or "-"}]})
        if used:
            raise HTTPException(422, "Aap yeh coupon pehle use kar chuke hain — one use per customer.")
    if c["type"] == "percent":
        d = subtotal * min(int(c["value"]), 90) // 100
        if c.get("max_discount"):
            d = min(d, int(c["max_discount"]))
    else:
        d = int(c["value"])
    return max(0, min(d, subtotal)), code


async def shipping_quote(pincode: str, lines: list[dict], subtotal_after_discount: int) -> dict:
    s = await get_settings()
    if not s["pickup_pincode"]:
        raise HTTPException(503, "Shipping rates abhi set up ho rahe hain — please try again soon.")
    weight = round(max(0.5, sum(l["weight_kg"] * l["qty"] for l in lines)), 2)
    q = await sr_rate(s["pickup_pincode"], pincode, weight)
    free = s["free_shipping_above"] and subtotal_after_discount >= int(s["free_shipping_above"])
    days = q["etd_days"] + int(s["dispatch_days"])
    eta = (now() + timedelta(days=days)).date().isoformat()
    return {"shipping": 0 if free else q["rate"], "courier": q["courier"], "courier_id": q["courier_id"],
            "estimated_delivery": eta, "weight_kg": weight, "free": bool(free)}


async def reserve(lines: list[dict]) -> bool:
    done = []
    for l in lines:
        try:
            async with product_lock(l["product_id"]):
                r = await db.products.update_one(
                    {"id": l["product_id"], "variants": {"$elemMatch": {"id": l["variant_id"], "stock": {"$gte": l["qty"]}}}},
                    {"$inc": {"variants.$.stock": -l["qty"]}})
        except Exception:
            await release(done)
            raise
        if r.modified_count != 1:
            await release(done)
            return False
        done.append(l)
    return True


async def release(lines: list[dict]):
    for l in lines:
        async with product_lock(l["product_id"]):
            await db.products.update_one({"id": l["product_id"], "variants.id": l["variant_id"]},
                                         {"$inc": {"variants.$.stock": l["qty"]}})


async def expire_reservations_loop():
    while True:
        try:
            cutoff = now_iso()
            async for co in db.checkouts.find({"status": "pending", "expires_at": {"$lt": cutoff}}, {"_id": 0}):
                claimed = await db.checkouts.find_one_and_update({"id": co["id"], "status": "pending"},
                                                                 {"$set": {"status": "expired"}})
                if claimed:
                    await release(co["lines"])
        except Exception as exc:
            logger.error("reservation sweep: %s", type(exc).__name__)
        await asyncio.sleep(60)


async def finalize(co: dict, payment_id: str, source: str) -> dict | None:
    existing = await db.orders.find_one({"checkout_id": co["id"]}, {"_id": 0})
    if existing:
        return existing
    prev = await db.checkouts.find_one_and_update(
        {"id": co["id"], "status": {"$in": ["pending", "expired", "failed", "cancelled"]}},
        {"$set": {"status": "finalizing"}})
    if not prev:
        for _ in range(10):
            await asyncio.sleep(0.5)
            existing = await db.orders.find_one({"checkout_id": co["id"]}, {"_id": 0})
            if existing:
                return existing
        return None
    state = {"reserved_again": False}
    try:
        return await _finalize_claimed(co, prev, payment_id, source, state)
    except Exception:
        # Never leave a paid checkout stuck in "finalizing": restore so a retry or webhook can complete it.
        if state["reserved_again"]:
            await release(co["lines"])
        await db.checkouts.update_one({"id": co["id"], "status": "finalizing"}, {"$set": {"status": prev["status"]}})
        await db.payment_events.insert_one({"id": new_id(), "event": "finalize_error", "checkout_id": co["id"],
                                            "source": source, "at": now_iso()})
        raise


async def _finalize_claimed(co: dict, prev: dict, payment_id: str, source: str, state: dict) -> dict | None:
    pay = await rzp("GET", f"/payments/{payment_id}")
    if pay.get("order_id") != co["razorpay_order_id"] or int(pay.get("amount", 0)) != co["total"] * 100:
        await security_log("payment_mismatch", checkout_id=co["id"], source=source)
        raise HTTPException(400, "Payment details match nahi hue.")
    if pay.get("status") == "authorized":
        pay = await rzp("POST", f"/payments/{payment_id}/capture", json={"amount": co["total"] * 100, "currency": "INR"})
    if pay.get("status") != "captured":
        raise HTTPException(402, "Payment abhi confirm nahi hua.")
    released = prev["status"] in ("expired", "failed", "cancelled")
    if released:
        state["reserved_again"] = await reserve(co["lines"])
    if released and not state["reserved_again"]:
        await rzp_refund(payment_id, co["total"] * 100, f"stockfail-{co['id']}")
        await db.checkouts.update_one({"id": co["id"]}, {"$set": {"status": "refunded_no_stock"}})
        await db.payment_events.insert_one({"id": new_id(), "event": "auto_refund_stock", "checkout_id": co["id"],
                                            "at": now_iso()})
        await notify_admin("refund", "Auto-refund: item sold out after payment", co["id"])
        await send_email(to=[co["customer"]["email"]], subject="Vastra Couture: payment refunded",
                         html=layout("Sorry, item sold out", "<p>Aapka payment receive hua, lekin item tab tak sold out ho gaya. "
                                     "Full refund initiate kar diya gaya hai — 5-7 working days mein account mein aa jayega.</p>"))
        return None
    order = {
        "id": new_id(), "checkout_id": co["id"], "status": "confirmed", "payment_status": "paid",
        "customer": co["customer"], "address": co["address"], "items": co["lines"], "subtotal": co["subtotal"],
        "discount": co["discount"], "coupon": co["coupon"], "shipping": co["shipping"], "total": co["total"],
        "courier_hint": co.get("courier_id"), "estimated_delivery": co["estimated_delivery"],
        "razorpay_order_id": co["razorpay_order_id"], "razorpay_payment_id": payment_id,
        "payment_method": pay.get("method", ""), "refunds": [], "refunded_amount": 0, "shipment": {},
        "status_history": [{"status": "confirmed", "at": now_iso(), "note": "Payment confirmed"}],
        "created_at": now_iso(),
    }
    await db.orders.insert_one(order.copy())
    state["reserved_again"] = False  # stock now belongs to the created order
    await db.checkouts.update_one({"id": co["id"]}, {"$set": {"status": "completed", "order_id": order["id"]}})
    await db.payment_events.insert_one({"id": new_id(), "event": "confirmed", "checkout_id": co["id"],
                                        "order_id": order["id"], "source": source, "at": now_iso()})
    if co["coupon"]:
        try:
            await db.coupon_redemptions.insert_one({"code": co["coupon"], "email": co["customer"]["email"],
                                                    "phone": co["customer"]["phone"], "order_id": order["id"]})
            await db.coupons.update_one({"code": co["coupon"]}, {"$inc": {"used_count": 1}})
        except Exception:
            await security_log("coupon_reuse_race", order_id=order["id"])
    for l in co["lines"]:
        await db.products.update_one({"id": l["product_id"]}, {"$inc": {"sold_count": l["qty"]}})
    asyncio.create_task(after_order(order))
    return order


def items_table(order: dict) -> str:
    rows = "".join(f"<tr><td style='padding:4px 0'>{escape(i['name'])} ({escape(i['color'])}, {escape(i['size'])}) × {i['qty']}</td>"
                   f"<td align='right'>₹{i['line_total']}</td></tr>" for i in order["items"])
    return (f"<table width='100%' style='font-size:14px'>{rows}"
            f"<tr><td>Discount</td><td align='right'>−₹{order['discount']}</td></tr>"
            f"<tr><td>Shipping</td><td align='right'>₹{order['shipping']}</td></tr>"
            f"<tr><td><b>Total paid</b></td><td align='right'><b>₹{order['total']}</b></td></tr></table>")


def short(order_id: str) -> str:
    return order_id.split("-")[0].upper()


async def after_order(order: dict):
    try:
        link = site_url(f"/track?order={order['id']}")
        await send_email(
            to=[order["customer"]["email"]], subject=f"Vastra Couture: order #{short(order['id'])} confirmed",
            html=layout("Shukriya! Aapka order confirm ho gaya",
                        f"<p>Hi {escape(order['customer']['name'])}, aapka order <b>#{short(order['id'])}</b> confirm ho gaya hai. "
                        f"Estimated delivery: <b>{order['estimated_delivery']}</b>.</p>{items_table(order)}"
                        f"<p><a href='{link}' style='color:#581825'>Track your order</a></p>"),
            idempotency_key=f"order-confirm-{order['id']}")
        await notify_admin("order", f"New order #{short(order['id'])} — ₹{order['total']}", order["id"])
        await email_admins(f"New order #{short(order['id'])}", "Naya order aaya hai!",
                           f"<p>{escape(order['customer']['name'])} — ₹{order['total']}</p>{items_table(order)}",
                           key=f"admin-order-{order['id']}")
        await low_stock_check([i["product_id"] for i in order["items"]])
    except Exception as exc:
        logger.error("after_order: %s", type(exc).__name__)
    if not shiprocket_ready():
        await shipment_alert(order["id"], "Shiprocket is not connected yet, so this order was not sent for shipping.")
        return
    try:
        sh = await push_shipment(order["id"])
        if not sh.get("awb"):
            await shipment_alert(order["id"], "Order reached Shiprocket but no courier/AWB was assigned.")
    except Exception as exc:
        detail = exc.detail if isinstance(exc, HTTPException) else "Unexpected error"
        await shipment_alert(order["id"], f"Could not send order to Shiprocket: {detail}")


async def shipment_alert(order_id: str, reason: str):
    try:
        await db.orders.update_one({"id": order_id}, {"$set": {"shipment.error": reason, "shipment.error_at": now_iso()}})
        await notify_admin("shipment", f"Order #{short(order_id)}: {reason}", order_id)
        link = site_url(f"/{env('ADMIN_PATH')}/orders/{order_id}")
        await email_admins(f"Shipment needs attention — order #{short(order_id)}", "Order abhi ship nahi hua",
                           f"<p>Order <b>#{short(order_id)}</b>: {escape(reason)}</p>"
                           f"<p>Please open the order in admin and use “Push to Shiprocket”.</p>"
                           f"<p><a href='{link}' style='color:#581825'>Open order in admin</a></p>",
                           key=f"ship-alert-{order_id}-{len(reason)}")
    except Exception as exc:
        logger.error("shipment_alert: %s", type(exc).__name__)


async def low_stock_check(product_ids: list[str]):
    low = (await get_settings())["low_stock_threshold"]
    alerts = []
    for p in await db.products.find({"id": {"$in": product_ids}}, {"_id": 0}).to_list(50):
        for v in p.get("variants", []):
            if v.get("stock", 0) <= low:
                alerts.append(f"{p['name']} — {v['color']} / {v['size']}: {v.get('stock', 0)} left")
    if alerts:
        await notify_admin("low_stock", "; ".join(alerts)[:500])
        await email_admins("Low stock alert", "Stock kam ho raha hai",
                           "<ul>" + "".join(f"<li>{escape(a)}</li>" for a in alerts) + "</ul>")


async def push_shipment(order_id: str) -> dict:
    o = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not o or o["status"] == "cancelled":
        raise HTTPException(404, "Order nahi mila")
    s = await get_settings()
    sh = o.get("shipment") or {}
    if not sh.get("shipment_id"):
        a, c = o["address"], o["customer"]
        first, _, last = c["name"].partition(" ")
        payload = {
            "order_id": short(o["id"]) + "-" + o["id"][-4:], "order_date": o["created_at"][:16].replace("T", " "),
            "pickup_location": s["pickup_location"], "billing_customer_name": first, "billing_last_name": last or ".",
            "billing_address": a["line1"], "billing_address_2": a.get("line2", ""), "billing_city": a["city"],
            "billing_pincode": a["pincode"], "billing_state": a["state"], "billing_country": "India",
            "billing_email": c["email"], "billing_phone": c["phone"][-10:], "shipping_is_billing": True,
            "order_items": [{"name": f"{i['name']} {i['color']} {i['size']}"[:100], "sku": i["variant_id"][:30],
                             "units": i["qty"], "selling_price": i["price"]} for i in o["items"]],
            "payment_method": "Prepaid", "sub_total": o["subtotal"] - o["discount"], "shipping_charges": o["shipping"],
            "length": 30, "breadth": 25, "height": 5,
            "weight": max(0.5, sum(i.get("weight_kg", 0.5) * i["qty"] for i in o["items"])),
        }
        res = await sr("POST", "/orders/create/adhoc", json=payload)
        sh = {"sr_order_id": res.get("order_id"), "shipment_id": res.get("shipment_id"), "tracking": []}
        await db.orders.update_one({"id": order_id}, {"$set": {"shipment": sh}})
    if sh.get("shipment_id") and not sh.get("awb"):
        body = {"shipment_id": sh["shipment_id"]}
        if o.get("courier_hint"):
            body["courier_id"] = o["courier_hint"]
        res = await sr("POST", "/courier/assign/awb", json=body)
        data = (res.get("response") or {}).get("data") or {}
        if data.get("awb_code"):
            sh.update(awb=data["awb_code"], courier=data.get("courier_name", ""), error="")
            await db.orders.update_one({"id": order_id}, {"$set": {"shipment": sh}})
            try:
                await sr("POST", "/courier/generate/pickup", json={"shipment_id": [sh["shipment_id"]]})
            except HTTPException:
                pass
    return sh


SR_MAP = {"PICKED UP": "shipped", "SHIPPED": "shipped", "IN TRANSIT": "shipped", "OUT FOR DELIVERY": "out_for_delivery",
          "DELIVERED": "delivered", "PICKUP SCHEDULED": "packed", "PICKUP GENERATED": "packed",
          "READY TO SHIP": "packed", "MANIFEST GENERATED": "packed", "CANCELED": None, "CANCELLED": None}


def map_sr_status(raw: str) -> str | None:
    raw = (raw or "").upper().strip()
    if raw in SR_MAP:
        return SR_MAP[raw]
    if "OUT FOR" in raw:
        return "out_for_delivery"
    if "DELIVERED" in raw and "UN" not in raw and "RTO" not in raw:
        return "delivered"
    if "TRANSIT" in raw or "SHIPPED" in raw or "PICKED" in raw:
        return "shipped"
    return None


ORDER_RANK = {"confirmed": 0, "packed": 1, "shipped": 2, "out_for_delivery": 3, "delivered": 4}


async def set_status(order_id: str, status: str, note: str = "", notify: bool = True) -> bool:
    o = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not o or o["status"] == status or o["status"] == "cancelled":
        return False
    if status != "cancelled" and ORDER_RANK.get(status, -1) < ORDER_RANK.get(o["status"], 0):
        return False
    await db.orders.update_one({"id": order_id}, {"$set": {"status": status},
                                                  "$push": {"status_history": {"status": status, "at": now_iso(), "note": note}}})
    if notify:
        link = site_url(f"/track?order={order_id}")
        await send_email(to=[o["customer"]["email"]],
                         subject=f"Vastra Couture: order #{short(order_id)} — {STATUS_LABEL[status]}",
                         html=layout(STATUS_LABEL[status],
                                     f"<p>Hi {escape(o['customer']['name'])}, aapke order <b>#{short(order_id)}</b> ka naya update: "
                                     f"<b>{STATUS_LABEL[status]}</b>.</p>"
                                     f"<p><a href='{link}' style='color:#581825'>Track your order</a></p>"),
                         idempotency_key=f"status-{order_id}-{status}")
    return True


async def apply_tracking(order: dict, raw_status: str, activities: list | None = None):
    upd = {"shipment.status": raw_status, "shipment.last_synced": now_iso()}
    if activities is not None:
        upd["shipment.tracking"] = activities[:30]
    await db.orders.update_one({"id": order["id"]}, {"$set": upd})
    mapped = map_sr_status(raw_status)
    if mapped:
        await set_status(order["id"], mapped, f"Courier: {raw_status}")
