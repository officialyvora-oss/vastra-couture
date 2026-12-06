import asyncio
import logging
from contextlib import suppress

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.cors import CORSMiddleware

from core import env, ensure_indexes, client, limiter, client_ip, security_log
import admin
import admin_auth
import catalog
import checkout
from orders_service import expire_reservations_loop

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("vastra")

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
for r in (catalog.router, checkout.router, admin_auth.router, admin.router):
    app.include_router(r)

MAX_BODY = 1_000_000
MAX_UPLOAD = 9 * 1024 * 1024
NO_STORE = ("/api/admin", "/api/checkout", "/api/orders", "/api/cart")


def too_deep(raw: bytes, limit: int = 12) -> bool:
    depth, in_str, esc = 0, False, False
    for b in raw:
        c = chr(b)
        if in_str:
            if esc:
                esc = False
            elif c == "\\":
                esc = True
            elif c == '"':
                in_str = False
        elif c == '"':
            in_str = True
        elif c in "[{":
            depth += 1
            if depth > limit:
                return True
        elif c in "]}":
            depth -= 1
    return False


@app.middleware("http")
async def guard(request: Request, call_next):
    path = request.url.path
    if path.startswith("/api") and not limiter.hit(f"global:{client_ip(request)}", 600, 60):
        return JSONResponse({"detail": "Thoda ruk jaiye — too many requests."}, status_code=429)
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        cap = MAX_UPLOAD if path == "/api/admin/media" else MAX_BODY
        if int(request.headers.get("content-length") or 0) > cap:
            return JSONResponse({"detail": "Request bahut badi hai."}, status_code=413)
        origin = request.headers.get("origin")
        allowed = [o for o in env("CORS_ORIGINS").split(",") if o]
        if origin and allowed and origin not in allowed and not path.startswith("/api/webhooks"):
            await security_log("origin_rejected", request, origin=origin[:100])
            return JSONResponse({"detail": "Request blocked."}, status_code=403)
        if "json" in request.headers.get("content-type", ""):
            raw = await request.body()
            if too_deep(raw):
                return JSONResponse({"detail": "Invalid request."}, status_code=400)
    response = await call_next(request)
    h = response.headers
    h["X-Frame-Options"] = "DENY"
    h["X-Content-Type-Options"] = "nosniff"
    h["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload"
    h["Referrer-Policy"] = "strict-origin-when-cross-origin"
    h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    h["Content-Security-Policy"] = "default-src 'none'; img-src 'self'; frame-ancestors 'none'"
    h["Cross-Origin-Opener-Policy"] = "same-origin"
    if path.startswith(NO_STORE):
        h["Cache-Control"] = "no-store"
        h["Pragma"] = "no-cache"
    return response


@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, exc: StarletteHTTPException):
    detail = exc.detail if isinstance(exc.detail, (str, dict)) else "Kuch gadbad ho gayi."
    if exc.status_code == 405:
        detail = "Not found"
        return JSONResponse({"detail": detail}, status_code=404)
    return JSONResponse({"detail": detail}, status_code=exc.status_code)


FIELD_NAMES = {"phone": "mobile number", "pincode": "pincode", "email": "email", "line1": "address", "city": "city",
               "name": "name", "qty": "quantity", "code": "code", "password": "password"}


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    fields = []
    for e in exc.errors():
        loc = [str(x) for x in e.get("loc", []) if not str(x).isdigit()]
        if loc and loc[-1] not in ("body", "query"):
            fields.append(FIELD_NAMES.get(loc[-1], loc[-1].replace("_", " ")))
    msg = "Kuch details sahi nahi hain — please check: " + ", ".join(sorted(set(fields))[:5]) if fields else \
        "Kuch details sahi nahi hain — please check the form."
    return JSONResponse({"detail": msg, "fields": sorted(set(fields))[:10]}, status_code=422)


@app.exception_handler(Exception)
async def server_error(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s", request.url.path)
    return JSONResponse({"detail": "Oops, kuch gadbad ho gayi. Please try again in a moment."}, status_code=500)


app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=[o for o in env("CORS_ORIGINS").split(",") if o],
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-CSRF-Token"],
)


@app.on_event("startup")
async def startup():
    app.state.tasks = [asyncio.create_task(ensure_indexes()), asyncio.create_task(expire_reservations_loop())]


@app.on_event("shutdown")
async def shutdown():
    for t in app.state.tasks:
        t.cancel()
        with suppress(asyncio.CancelledError):
            await t
    client.close()
