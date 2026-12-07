# Vastra Couture — PRD

## Original problem
Full e-commerce site for Vastra Couture (Moni Mishra, @vastra_couture_24) — Indian ethnic women's wear. Gold & beige palette, Martel / Cormorant Garamond / Baloo 2, Hinglish tone, EN/HI toggle, Razorpay-only payments, Shiprocket shipping, hidden admin panel with MFA, extensive security requirements. Products to be added later by the client via admin.

## User choices
- No customer login (guest checkout; wishlist & bag saved on device). Mobile OTP deferred.
- Razorpay + Shiprocket keys to be added later (code complete; disabled until keys set).
- Logo used as-is (maroon/pink) with gold/beige site palette + deep wine accent.
- Single admin: vastracouture1994@gmail.com (ADMIN_EMAILS env).

## Architecture
- FastAPI: core.py (db, rate limit, logs), catalog.py (public catalogue/media/contact/newsletter), checkout.py (cart validate, quote, initiate, verify, webhooks, order lookup), orders_service.py (pricing, atomic stock reservation, finalize, emails, Shiprocket push/tracking), admin_auth.py (password + TOTP MFA, setup/reset via 15-min email link, HttpOnly SameSite=Strict sessions, CSRF), admin.py (dashboard, products/variants/media, stock, orders, refunds, coupons, customers purge, logs, settings), integrations.py (Razorpay/Shiprocket via httpx), emailer.py (Emergent managed email), storage.py (Emergent object storage).
- React: storefront pages in src/pages, admin in src/admin (lazy-loaded at /vc-atelier-desk).

## Implemented (Dec 2026)
- All storefront pages, filters/sort, bag drawer, Buy Now, one-page checkout, order confirmation, tracking, policies, 404, bilingual UI.
- Admin panel complete; setup link emailed to client.
- Security: headers, CSRF, origin check, body size/depth limits, rate limits, honeypots, generic errors, audit/security/payment logs, admin failed-login alerts.
- Fixes after review: finalize never stuck/handles cancelled checkouts; network errors release stock; setup-email failure surfaced.

## Iteration 3 (Dec 2026)
- No language toggle: English site with Hindi accent headings (Martel); tagline highlighted in hero/header/footer; gold-recoloured logo (public/logo-gold.png).
- Boutique section with Google Map embed (home + contact), address editable in settings.
- Product reviews (submit -> admin moderation -> published, stars summary).
- Admin: categories CRUD, reviews moderation, banner photo upload, editable optional size guide (global + per product), shipment failure alerts, session keep-alive.
- New pages: /faqs, /fabric-care; returns & exchange policy. No stock/generated images on storefront.

## Backlog / P1
- Add RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET / RAZORPAY_WEBHOOK_SECRET, SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD / SHIPROCKET_WEBHOOK_TOKEN; register webhooks (/api/webhooks/razorpay, /api/webhooks/courier-updates).
- Customer accounts (order history, saved addresses) — user earlier chose no login; confirm. Purge reviews on customer data delete; review pagination; cancel Shiprocket shipment on order cancel; coupon reservation at checkout; refund cap inside lock.
- Hindi translations for policy page bodies; CSP/frame headers for frontend HTML at hosting level; CAPTCHA; mobile OTP (SMS provider).
- Remove test admin (qa-admin@vastracouture-qa.com) and BOT_BLOCK_HEADLESS=true before production.
