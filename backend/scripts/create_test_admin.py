"""Preview-only: creates a test admin for automated testing. Never run in production."""
import asyncio
import sys

import bcrypt
import pyotp

sys.path.insert(0, "/app/backend")
from core import db, new_id, now_iso  # noqa: E402

EMAIL = "qa-admin@vastracouture-qa.com"
PASSWORD = "Qa!Vastra2026x"
SECRET = "JBSWY3DPEHPK3PXPVASTRAQA"


async def main():
    await db.admins.update_one({"email": EMAIL}, {"$set": {
        "email": EMAIL, "active": True, "password_hash": bcrypt.hashpw(PASSWORD.encode(), bcrypt.gensalt()).decode(),
        "totp_secret": SECRET, "failed_count": 0, "locked_until": ""},
        "$setOnInsert": {"id": new_id(), "created_at": now_iso()}}, upsert=True)
    print("ok", pyotp.TOTP(SECRET).now())


asyncio.run(main())
