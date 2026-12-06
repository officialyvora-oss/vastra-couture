import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Lock, Truck, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, img, inr, uuid, waLink } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { Divider, WhatsAppIcon } from "@/components/brand/BrandIcons";

const loadRzp = () => new Promise((res, rej) => {
  if (window.Razorpay) return res();
  const s = document.createElement("script");
  s.src = "https://checkout.razorpay.com/v1/checkout.js";
  s.onload = res; s.onerror = () => rej(new Error("Payment window load nahi hua. Please check your internet."));
  document.body.appendChild(s);
});

const F = ({ id, label, err, children }) => (
  <div>
    <label htmlFor={id} className="label">{label}</label>
    {children}
    {err && <p className="mt-1 text-sm text-[var(--warn)]" role="alert" id={`${id}-err`}>{err}</p>}
  </div>
);

export default function Checkout() {
  const { t, lang } = useLang();
  const { cart, clearCart, syncCart, settings } = useStore();
  const loc = useLocation();
  const nav = useNavigate();
  const buyNow = loc.state?.buyNow;
  const items = useMemo(() => (buyNow ? [buyNow] : cart), [buyNow, cart]);
  const [cfg, setCfg] = useState({ payments_ready: true, shipping_ready: true, states: [] });
  const [f, setF] = useState(() => ({ name: "", email: "", phone: "", line1: "", line2: "", landmark: "", city: "", state: "", pincode: "", ...JSON.parse(sessionStorage.getItem("vc_ck") || "{}") }));
  const [hp, setHp] = useState("");
  const [errs, setErrs] = useState({});
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState("");
  const [quote, setQuote] = useState(null);
  const [qErr, setQErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [payErr, setPayErr] = useState("");
  const idem = useRef(uuid());
  const lock = useRef(false);

  useEffect(() => { api.get("/checkout/config").then((r) => setCfg(r.data)).catch(() => {}); if (!buyNow) syncCart().catch(() => {}); /* eslint-disable-next-line */ }, []);
  useEffect(() => { const { name, email, phone, line1, line2, landmark, city, state, pincode } = f; sessionStorage.setItem("vc_ck", JSON.stringify({ name, email, phone, line1, line2, landmark, city, state, pincode })); }, [f]);

  const payload = useMemo(() => items.map((x) => ({ product_id: x.product_id, variant_id: x.variant_id, qty: x.qty })), [items]);
  useEffect(() => {
    if (!/^[1-9]\d{5}$/.test(f.pincode) || !payload.length) { setQuote(null); return; }
    const id = setTimeout(() => {
      setQErr("");
      api.post("/checkout/quote", { items: payload, pincode: f.pincode, coupon: applied, ...(f.email ? { email: f.email } : {}), ...(/^\d{10}$/.test(f.phone) ? { phone: f.phone } : {}) })
        .then((r) => setQuote(r.data))
        .catch((e) => { setQuote(null); setQErr(errMsg(e)); if (applied && e?.response?.status === 422) setApplied(""); });
    }, 450);
    return () => clearTimeout(id);
  }, [f.pincode, payload, applied, f.email, f.phone]);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: k === "phone" || k === "pincode" ? e.target.value.replace(/\D/g, "").slice(0, k === "phone" ? 10 : 6) : e.target.value }));
  const validate = () => {
    const e = {};
    if (f.name.trim().length < 2) e.name = t("required");
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = t("badEmail");
    if (!/^[6-9]\d{9}$/.test(f.phone)) e.phone = t("badPhone");
    if (f.line1.trim().length < 5) e.line1 = t("required");
    if (f.city.trim().length < 2) e.city = t("required");
    if (!f.state) e.state = t("required");
    if (!/^[1-9]\d{5}$/.test(f.pincode)) e.pincode = t("badPin");
    setErrs(e);
    return !Object.keys(e).length;
  };

  const pay = async (ev) => {
    ev.preventDefault();
    if (lock.current) return;
    setPayErr("");
    if (!validate()) { toast.error("Kuch details missing hain — please check the form."); return; }
    if (!quote) { toast.error(qErr || t("enterPincode")); return; }
    lock.current = true; setBusy(true);
    try {
      await loadRzp();
      const { data: co } = await api.post("/checkout/initiate", {
        idempotency_key: idem.current, items: payload, coupon: applied, website: hp,
        customer: { name: f.name, email: f.email, phone: f.phone },
        address: { line1: f.line1, line2: f.line2, landmark: f.landmark, city: f.city, state: f.state, pincode: f.pincode },
      });
      const reset = () => { idem.current = uuid(); lock.current = false; setBusy(false); };
      const rz = new window.Razorpay({
        key: co.key_id, order_id: co.razorpay_order_id, amount: co.amount, currency: "INR",
        name: "Vastra Couture", description: "Where tradition meets elegance", timeout: 840,
        prefill: { name: co.name, email: co.email, contact: co.phone }, theme: { color: "#B5891C" },
        handler: async (resp) => {
          try {
            const { data } = await api.post("/checkout/verify", { checkout_id: co.checkout_id, ...resp });
            sessionStorage.setItem("vc_last_email", f.email);
            if (!buyNow) clearCart();
            nav(`/order/${data.order_id}`, { replace: true });
          } catch (e) { setPayErr(errMsg(e)); reset(); }
        },
        modal: { ondismiss: () => { api.post(`/checkout/${co.checkout_id}/cancel`).catch(() => {}); reset(); }, confirm_close: true },
      });
      rz.on("payment.failed", () => { setPayErr(t("payFailed")); api.post(`/checkout/${co.checkout_id}/failed`).catch(() => {}); });
      rz.open();
    } catch (e) {
      const d = e?.response?.data?.detail;
      if (e?.response?.status === 409 && d?.problems) { await syncCart().catch(() => {}); }
      setPayErr(errMsg(e)); idem.current = uuid(); lock.current = false; setBusy(false);
    }
  };

  if (!items.length) return (
    <div className="mx-auto max-w-lg px-5 py-24 text-center" data-testid="checkout-empty">
      <h1 className="h-display text-3xl text-[var(--wine)]">{t("bagEmpty")}</h1>
      <Link to="/shop" className="btn-gold mt-6">{t("shopAll")}</Link>
    </div>
  );
  const subtotal = quote?.subtotal ?? items.reduce((s, x) => s + x.price * x.qty, 0);

  return (
    <form onSubmit={pay} noValidate className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-[1fr_400px] lg:px-8" data-testid="checkout-page">
      <div className="space-y-8">
        <div><p className="eyebrow mb-2">{t("checkout")}</p><h1 className="h-display text-4xl text-[var(--wine)]">{t("checkout")}</h1></div>
        <section className="space-y-4">
          <h2 className="h-sub text-2xl">{t("contactDetails")}</h2>
          <F id="name" label={t("fullName")} err={errs.name}><input id="name" className="field" autoComplete="name" value={f.name} onChange={set("name")} aria-invalid={!!errs.name} data-testid="checkout-name-input" /></F>
          <div className="grid gap-4 sm:grid-cols-2">
            <F id="email" label={t("email")} err={errs.email}><input id="email" type="email" className="field" autoComplete="email" value={f.email} onChange={set("email")} aria-invalid={!!errs.email} data-testid="checkout-email-input" /></F>
            <F id="phone" label={t("mobile")} err={errs.phone}><input id="phone" type="tel" inputMode="numeric" className="field" autoComplete="tel-national" value={f.phone} onChange={set("phone")} aria-invalid={!!errs.phone} data-testid="checkout-phone-input" /></F>
          </div>
        </section>
        <section className="space-y-4">
          <h2 className="h-sub text-2xl">{t("deliveryAddress")}</h2>
          <F id="line1" label={t("line1")} err={errs.line1}><input id="line1" className="field" autoComplete="address-line1" value={f.line1} onChange={set("line1")} aria-invalid={!!errs.line1} data-testid="checkout-line1-input" /></F>
          <F id="line2" label={t("line2")}><input id="line2" className="field" autoComplete="address-line2" value={f.line2} onChange={set("line2")} data-testid="checkout-line2-input" /></F>
          <F id="landmark" label={t("landmark")}><input id="landmark" className="field" value={f.landmark} onChange={set("landmark")} data-testid="checkout-landmark-input" /></F>
          <div className="grid gap-4 sm:grid-cols-3">
            <F id="pincode" label={t("pincode")} err={errs.pincode}><input id="pincode" inputMode="numeric" className="field" autoComplete="postal-code" value={f.pincode} onChange={set("pincode")} aria-invalid={!!errs.pincode} data-testid="checkout-pincode-input" /></F>
            <F id="city" label={t("city")} err={errs.city}><input id="city" className="field" autoComplete="address-level2" value={f.city} onChange={set("city")} aria-invalid={!!errs.city} data-testid="checkout-city-input" /></F>
            <F id="state" label={t("state")} err={errs.state}>
              <select id="state" className="field" autoComplete="address-level1" value={f.state} onChange={set("state")} aria-invalid={!!errs.state} data-testid="checkout-state-select">
                <option value="">—</option>{cfg.states.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </F>
          </div>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} className="hidden" aria-hidden="true" />
        </section>
      </div>

      <aside className="space-y-5 lg:sticky lg:top-32 lg:self-start">
        <div className="card-soft space-y-4 p-5" data-testid="order-summary">
          <h2 className="h-sub text-2xl">{t("orderSummary")}</h2>
          <ul className="space-y-3">
            {(quote?.lines || items).map((x) => (
              <li key={x.variant_id} className="flex gap-3 text-sm">
                <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md bg-[var(--cream)]">{x.image && <img src={img(x.image)} alt="" className="h-full w-full object-cover" />}</div>
                <div className="flex-1"><p className="font-medium leading-snug">{lang === "hi" && x.name_hi ? x.name_hi : x.name}</p><p className="text-[var(--muted)]">{x.color} · {x.size} · ×{x.qty}</p></div>
                <span className="font-semibold">{inr(x.price * x.qty)}</span>
              </li>
            ))}
          </ul>
          {quote?.problems?.length > 0 && <p className="rounded-lg bg-[var(--beige)] p-3 text-sm" role="alert">Kuch items ka stock badal gaya — quantities update kar di gayi hain.</p>}
          <div className="flex gap-2">
            <label htmlFor="coupon" className="sr-only">{t("coupon")}</label>
            <input id="coupon" className="field uppercase" placeholder={t("coupon")} value={coupon} maxLength={20} onChange={(e) => setCoupon(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} data-testid="coupon-input" />
            <button type="button" className="btn-outline shrink-0" onClick={() => { if (!quote && !/^[1-9]\d{5}$/.test(f.pincode)) return toast.error(t("enterPincode")); setApplied(coupon); }} data-testid="coupon-apply-btn">{t("applyCoupon")}</button>
          </div>
          {applied && quote?.coupon && <p className="text-sm text-[var(--ok)]" data-testid="coupon-applied">“{quote.coupon}” applied</p>}
          <Divider />
          <dl className="space-y-2 text-[15px]">
            <div className="flex justify-between"><dt>{t("subtotal")}</dt><dd data-testid="summary-subtotal">{inr(subtotal)}</dd></div>
            {quote?.discount > 0 && <div className="flex justify-between text-[var(--ok)]"><dt>{t("discount")}</dt><dd data-testid="summary-discount">−{inr(quote.discount)}</dd></div>}
            <div className="flex justify-between"><dt>{t("shipping")}</dt><dd data-testid="summary-shipping">{quote ? (quote.shipping ? inr(quote.shipping) : "Free") : "—"}</dd></div>
            {quote && <div className="flex justify-between text-sm text-[var(--muted)]"><dt className="flex items-center gap-1"><Truck size={16} /> {t("eta")}</dt><dd data-testid="summary-eta">{new Date(quote.estimated_delivery).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", weekday: "short" })}</dd></div>}
            <div className="flex justify-between border-t border-[var(--gold-line)] pt-3 text-lg font-semibold"><dt>{t("total")}</dt><dd data-testid="summary-total">{quote ? inr(quote.total) : "—"}</dd></div>
          </dl>
          {!quote && !qErr && <p className="text-sm text-[var(--muted)]">{t("enterPincode")}</p>}
          {qErr && <p className="flex gap-2 text-sm text-[var(--warn)]" role="alert" data-testid="quote-error"><AlertCircle size={18} className="shrink-0" /> {qErr}</p>}
          {payErr && <p className="flex gap-2 rounded-lg border border-[var(--warn)]/40 bg-[#FBEFE7] p-3 text-sm text-[var(--warn)]" role="alert" data-testid="payment-error"><AlertCircle size={18} className="shrink-0" /> {payErr}</p>}
          {!cfg.payments_ready ? (
            <div className="space-y-3 rounded-lg bg-[var(--beige)] p-3 text-sm" data-testid="payments-not-ready">
              <p>{t("payNotReady")}</p>
              <a href={waLink(settings.whatsapp_number, "Hi! I want to order from Vastra Couture.")} target="_blank" rel="noopener noreferrer" className="btn-outline w-full"><WhatsAppIcon size={18} /> {t("dmCta")}</a>
            </div>
          ) : (
            <button type="submit" className="btn-gold w-full" disabled={busy || !quote} data-testid="pay-now-btn"><Lock size={18} /> {busy ? t("processing") : `${t("pay")}${quote ? " · " + inr(quote.total) : ""}`}</button>
          )}
          <p className="text-center text-xs text-[var(--muted)]">{t("payNote")}</p>
        </div>
      </aside>
    </form>
  );
}
