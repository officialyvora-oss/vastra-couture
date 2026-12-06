import base64
import hashlib
import hmac
import io
import re
import secrets
from datetime import timedelta

import bcrypt
import pyotp
import qrcode
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from core import (db, env, admin_emails, new_id, now, now_iso, rate_limit, honeypot, block_bots, security_log,
                  notify_admin, limiter, client_ip, mask_email)
from emailer import send_email, layout, site_url, email_admins

router = APIRouter(prefix="/api/admin/auth")
COOKIE = "vc_admin"
IDLE_MIN = 30
ABS_HOURS = 12
_DUMMY = bcrypt.hashpw(b"dummy-password-for-timing", bcrypt.gensalt())
GENERIC_FAIL = "Email, password ya code galat hai."


def sha(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def strong(pw: str) -> bool:
    return (len(pw) >= 10 and re.search(r"[a-z]", pw) and re.search(r"[A-Z]", pw) and re.search(r"\d", pw)
            and re.search(r"[^A-Za-z0-9]", pw)) is not None and len(pw) <= 128


async def require_admin(request: Request) -> dict:
    token = request.cookies.get(COOKIE)
    sess = await db.admin_sessions.find_one({"token_hash": sha(token)}, {"_id": 0}) if token else None
    t = now()
    if not sess or sess["expires_at"] < t.isoformat() or sess["last_seen"] < (t - timedelta(minutes=IDLE_MIN)).isoformat():
        if sess:
            await db.admin_sessions.delete_one({"token_hash": sess["token_hash"]})
        await security_log("admin_access_denied", request, path=request.url.path[:80])
        raise HTTPException(404, "Not found")
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        if not hmac.compare_digest(request.headers.get("x-csrf-token", ""), sess["csrf"]):
            await security_log("csrf_failed", request)
            raise HTTPException(403, "Session check failed. Please refresh and try again.")
    admin = await db.admins.find_one({"id": sess["admin_id"], "active": True}, {"_id": 0})
    if not admin:
        raise HTTPException(404, "Not found")
    await db.admin_sessions.update_one({"token_hash": sess["token_hash"]}, {"$set": {"last_seen": t.isoformat()}})
    return {"id": admin["id"], "email": admin["email"], "csrf": sess["csrf"]}


class LoginIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    website: str = ""


class MfaIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mfa_token: str = Field(max_length=100)
    code: str = Field(pattern=r"^\d{6}$")


async def _fail(request: Request, admin: dict | None, email: str, reason: str):
    await security_log("admin_login_failed", request, email=mask_email(email), reason=reason)
    await notify_admin("security", f"Failed admin login attempt ({mask_email(email)}) from {client_ip(request)}")
    if admin:
        n = admin.get("failed_count", 0) + 1
        upd = {"failed_count": n}
        if n >= 5:
            upd = {"failed_count": 0, "locked_until": (now() + timedelta(minutes=15)).isoformat()}
        await db.admins.update_one({"id": admin["id"]}, {"$set": upd})
    if limiter.hit("admin-fail-alert", 1, 300):
        await email_admins("Failed admin login attempt", "Admin login failed",
                           f"<p>Ek failed admin login attempt hua hai ({reason}).</p><p>Time: {now_iso()} UTC. "
                           "Agar yeh aap nahi the, please apna password reset karein.</p>")
    raise HTTPException(401, GENERIC_FAIL)


@router.post("/login")
async def login(body: LoginIn, request: Request):
    honeypot(body.website)
    block_bots(request)
    rate_limit(request, "admin-login", 10, 900)
    email = body.email.lower()
    admin = await db.admins.find_one({"email": email, "active": True}, {"_id": 0})
    stored = (admin or {}).get("password_hash")
    ok = bcrypt.checkpw(body.password.encode(), stored.encode()) if stored else (bcrypt.checkpw(b"x", _DUMMY) and False)
    if admin and admin.get("locked_until", "") > now_iso():
        await security_log("admin_login_locked", request, email=mask_email(email))
        raise HTTPException(401, GENERIC_FAIL)
    if not ok:
        await _fail(request, admin, email, "password")
    token = secrets.token_urlsafe(32)
    await db.admin_tokens.insert_one({"token_hash": sha(token), "kind": "mfa", "admin_id": admin["id"], "used": False,
                                      "expires_at": (now() + timedelta(minutes=5)).isoformat(),
                                      "expires_at_dt": now() + timedelta(minutes=5)})
    return {"mfa_required": True, "mfa_token": token}


@router.post("/mfa")
async def mfa(body: MfaIn, request: Request, response: Response):
    rate_limit(request, "admin-mfa", 10, 900)
    tok = await db.admin_tokens.find_one_and_update(
        {"token_hash": sha(body.mfa_token), "kind": "mfa", "used": False, "expires_at": {"$gt": now_iso()},
         "attempts": {"$not": {"$gte": 3}}},
        {"$inc": {"attempts": 1}})
    admin = await db.admins.find_one({"id": tok["admin_id"], "active": True}, {"_id": 0}) if tok else None
    if not admin:
        raise HTTPException(401, "Code expire ho gaya. Please login again.")
    totp = pyotp.TOTP(admin["totp_secret"])
    step = int(now().timestamp()) // 30
    replay = admin.get("last_totp_code") == body.code and step - admin.get("last_totp_step", 0) <= 2
    if replay or not totp.verify(body.code, valid_window=1):
        await _fail(request, admin, admin["email"], "mfa")
    await db.admin_tokens.update_one({"token_hash": tok["token_hash"]}, {"$set": {"used": True}})
    await db.admins.update_one({"id": admin["id"]}, {"$set": {"failed_count": 0, "last_totp_step": step,
                                                              "last_totp_code": body.code, "last_login": now_iso()}})
    old = request.cookies.get(COOKIE)
    if old:
        await db.admin_sessions.delete_one({"token_hash": sha(old)})
    token, csrf = secrets.token_urlsafe(48), secrets.token_urlsafe(32)
    t = now()
    await db.admin_sessions.insert_one({"token_hash": sha(token), "admin_id": admin["id"], "csrf": csrf,
                                        "created_at": t.isoformat(), "last_seen": t.isoformat(),
                                        "expires_at": (t + timedelta(hours=ABS_HOURS)).isoformat(),
                                        "expires_at_dt": t + timedelta(hours=ABS_HOURS), "ip": client_ip(request)})
    response.set_cookie(COOKIE, token, httponly=True, secure=True, samesite="strict", path="/api",
                        max_age=ABS_HOURS * 3600)
    await security_log("admin_login_success", request, admin_id=admin["id"])
    return {"ok": True, "email": admin["email"], "csrf": csrf}


@router.get("/me")
async def me(admin: dict = Depends(require_admin)):
    return {"email": admin["email"], "csrf": admin["csrf"], "idle_minutes": IDLE_MIN}


@router.post("/logout")
async def logout(request: Request, response: Response, admin: dict = Depends(require_admin)):
    await db.admin_sessions.delete_one({"token_hash": sha(request.cookies.get(COOKIE, ""))})
    response.delete_cookie(COOKIE, path="/api", secure=True, httponly=True, samesite="strict")
    await security_log("admin_logout", request, admin_id=admin["id"])
    return {"ok": True}


class SetupReq(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    website: str = ""


@router.post("/setup-request")
async def setup_request(body: SetupReq, request: Request):
    honeypot(body.website)
    rate_limit(request, "admin-setup", 3, 900)
    email = body.email.lower()
    msg = {"ok": True, "message": "Agar yeh email registered admin hai, toh 15 minute valid link bhej diya gaya hai."}
    await security_log("admin_reset_requested", request, email=mask_email(email))
    if email not in admin_emails():
        return msg
    admin = await db.admins.find_one({"email": email}, {"_id": 0})
    if not admin:
        admin = {"id": new_id(), "email": email, "active": True, "created_at": now_iso()}
        await db.admins.insert_one(admin.copy())
    token = secrets.token_urlsafe(40)
    await db.admin_tokens.update_many({"admin_id": admin["id"], "kind": "setup", "used": False}, {"$set": {"used": True}})
    await db.admin_tokens.insert_one({"token_hash": sha(token), "kind": "setup", "admin_id": admin["id"], "used": False,
                                      "totp_pending": pyotp.random_base32(),
                                      "expires_at": (now() + timedelta(minutes=15)).isoformat(),
                                      "expires_at_dt": now() + timedelta(minutes=15)})
    link = site_url(f"/{env('ADMIN_PATH')}/setup?token={token}")
    sent = await send_email(to=[email], subject="Vastra Couture admin: set your password",
                     html=layout("Admin password set karein",
                                 f"<p>Is link se apna admin password aur authenticator set karein. Link 15 minute mein expire "
                                 f"ho jayega aur sirf ek baar kaam karega.</p><p><a href='{link}' style='color:#581825'>Set up admin access</a></p>"
                                 "<p>Agar aapne yeh request nahi ki, toh is email ko ignore karein.</p>"))
    if not sent:
        await security_log("admin_setup_email_failed", request, email=mask_email(email))
        raise HTTPException(503, "Email abhi nahi ja paya. Please 2-3 minute baad dobara try karein.")
    return msg


async def _setup_token(token: str) -> dict:
    tok = await db.admin_tokens.find_one({"token_hash": sha(token[:100]), "kind": "setup", "used": False,
                                          "expires_at": {"$gt": now_iso()}}, {"_id": 0})
    if not tok:
        raise HTTPException(400, "Link expire ho gaya ya pehle use ho chuka hai. Please request a new link.")
    return tok


@router.get("/setup/verify")
async def setup_verify(token: str, request: Request):
    rate_limit(request, "admin-setup-v", 20, 900)
    tok = await _setup_token(token)
    admin = await db.admins.find_one({"id": tok["admin_id"]}, {"_id": 0})
    uri = pyotp.TOTP(tok["totp_pending"]).provisioning_uri(name=admin["email"], issuer_name="Vastra Couture Admin")
    img = qrcode.make(uri)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return {"email": admin["email"], "secret": tok["totp_pending"],
            "qr": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()}


class SetupIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(max_length=100)
    password: str = Field(max_length=128)
    code: str = Field(pattern=r"^\d{6}$")


@router.post("/setup/complete")
async def setup_complete(body: SetupIn, request: Request):
    rate_limit(request, "admin-setup-c", 10, 900)
    tok = await _setup_token(body.token)
    if not strong(body.password):
        raise HTTPException(422, "Password kam se kam 10 characters ka ho, with uppercase, lowercase, number aur symbol.")
    if not pyotp.TOTP(tok["totp_pending"]).verify(body.code, valid_window=1):
        raise HTTPException(422, "Authenticator code galat hai. Please try again.")
    used = await db.admin_tokens.find_one_and_update({"token_hash": tok["token_hash"], "used": False},
                                                     {"$set": {"used": True}})
    if not used:
        raise HTTPException(400, "Link pehle use ho chuka hai.")
    pw = bcrypt.hashpw(body.password.encode(), bcrypt.gensalt(12)).decode()
    await db.admins.update_one({"id": tok["admin_id"]}, {"$set": {"password_hash": pw, "totp_secret": tok["totp_pending"],
                                                                  "failed_count": 0, "locked_until": "",
                                                                  "updated_at": now_iso()}})
    await db.admin_sessions.delete_many({"admin_id": tok["admin_id"]})
    await security_log("admin_password_set", request, admin_id=tok["admin_id"])
    return {"ok": True}
