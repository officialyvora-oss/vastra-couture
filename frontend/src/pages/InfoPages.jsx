import { useState } from "react";
import { Link } from "react-router-dom";
import { Heart, Instagram, Mail } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, img, inr, waLink } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { Divider, DiyaIcon, SpoolIcon, NeedleIcon, WhatsAppIcon } from "@/components/brand/BrandIcons";
import { SizeGuideTable } from "@/components/shop/SizeGuideTable";

const Page = ({ eyebrow, title, children, testid }) => (
  <div className="mx-auto max-w-3xl px-5 py-14" data-testid={testid}>
    {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
    <h1 className="h-display text-4xl text-[var(--wine)] sm:text-5xl">{title}</h1>
    <Divider className="my-8 max-w-xs" />
    <div className="prose-vc fade-in text-[var(--ink)]">{children}</div>
  </div>
);

export function NotFoundInner() { return null; }

export function About() {
  const { t, lang } = useLang();
  const hi = lang === "hi";
  return (
    <div className="mx-auto max-w-3xl px-5 py-14 text-center" data-testid="about-page">
      <DiyaIcon size={36} className="mx-auto text-[var(--gold-rich)]" />
      <p className="eyebrow mt-4">{t("ourStory")}</p>
      <h1 className="h-display mt-2 text-4xl text-[var(--wine)] sm:text-5xl">{hi ? "एक छोटे बुटीक का बड़ा सपना" : "A small boutique with a big dream"}</h1>
      <Divider className="mx-auto my-8 max-w-xs" />
      <div className="prose-vc space-y-4 text-left" data-testid="about-placeholder">
        <p>{hi ? "[प्लेसहोल्डर] वस्त्र कूचर की कहानी जल्द ही यहाँ होगी — मोनी मिश्रा अपने शब्दों में बताएँगी कि यह सफ़र कैसे शुरू हुआ।" : "[Placeholder] The Vastra Couture story will live here soon — Moni Mishra will share, in her own words, how this journey began."}</p>
        <p>{hi ? "तब तक इतना जानिए: हर पीस हाथ से चुना जाता है, परंपरा का सम्मान करते हुए और आपकी जेब का ख़्याल रखते हुए।" : "Till then, bas itna jaan lijiye: every piece is handpicked, honouring tradition and staying kind to your pocket."}</p>
      </div>
      <div className="mt-12 grid gap-6 sm:grid-cols-2">
        {[[NeedleIcon, "handcrafted", hi ? "कढ़ाई, गोटा और ज़री — छोटी-छोटी डिटेल्स जो फ़र्क लाती हैं।" : "Embroidery, gota and zari — the little details that make the difference."],
          [SpoolIcon, "ourCraft", hi ? "भारत भर के कारीगरों और बुनकरों के साथ।" : "Working with artisans and weavers across India."]].map(([I, k, d]) => (
          <div key={k} className="card-soft p-6 text-left"><I size={24} className="text-[var(--gold-deep)]" /><p className="h-sub mt-3 text-xl">{t(k)}</p><p className="mt-1 text-sm text-[var(--muted)]">{d}</p></div>
        ))}
      </div>
    </div>
  );
}

export function Contact() {
  const { t } = useLang();
  const { settings } = useStore();
  const [f, setF] = useState({ name: "", email: "", phone: "", message: "", website: "" });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (f.name.trim().length < 2) er.name = t("required");
    if (!/^\S+@\S+\.\S+$/.test(f.email)) er.email = t("badEmail");
    if (f.message.trim().length < 5) er.message = t("required");
    setErrs(er); if (Object.keys(er).length) return;
    setBusy(true);
    try { await api.post("/contact", f); toast.success(t("contactOk")); setF({ name: "", email: "", phone: "", message: "", website: "" }); }
    catch (x) { toast.error(errMsg(x)); } finally { setBusy(false); }
  };
  const fld = (k, label, type = "text", ac) => (
    <div><label className="label" htmlFor={`c-${k}`}>{label}</label>
      <input id={`c-${k}`} type={type} autoComplete={ac} className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={!!errs[k]} data-testid={`contact-${k}-input`} />
      {errs[k] && <p className="mt-1 text-sm text-[var(--warn)]" role="alert">{errs[k]}</p>}</div>
  );
  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-5 py-14 md:grid-cols-2" data-testid="contact-page">
      <div>
        <p className="eyebrow mb-2">{t("contact")}</p>
        <h1 className="h-display text-4xl text-[var(--wine)]">{t("contactTitle")}</h1>
        <p className="mt-3 text-[var(--muted)]">{t("dmSub")}</p>
        <div className="mt-8 space-y-2">
          <a href={waLink(settings.whatsapp_number, "Hi Vastra Couture!")} target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] items-center gap-3"><WhatsAppIcon size={22} className="text-[#1F7A3A]" /> WhatsApp</a>
          <a href="https://instagram.com/vastra_couture_24" target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] items-center gap-3"><Instagram size={22} strokeWidth={1.6} /> @vastra_couture_24</a>
          {settings.contact_email && <a href={`mailto:${settings.contact_email}`} className="flex min-h-[44px] items-center gap-3"><Mail size={22} strokeWidth={1.6} /> {settings.contact_email}</a>}
        </div>
      </div>
      <form onSubmit={submit} noValidate className="card-soft space-y-4 p-6" data-testid="contact-form">
        {fld("name", t("fullName"), "text", "name")}
        {fld("email", t("email"), "email", "email")}
        {fld("phone", t("mobile"), "tel", "tel")}
        <div><label className="label" htmlFor="c-message">{t("message")}</label>
          <textarea id="c-message" rows={5} maxLength={2000} className="field" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} aria-invalid={!!errs.message} data-testid="contact-message-input" />
          {errs.message && <p className="mt-1 text-sm text-[var(--warn)]" role="alert">{errs.message}</p>}</div>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
        <button className="btn-gold w-full" disabled={busy} data-testid="contact-submit-btn">{t("send")}</button>
      </form>
    </div>
  );
}

export function Wishlist() {
  const { t, pick } = useLang();
  const { wishlist, toggleWish } = useStore();
  return (
    <div className="mx-auto max-w-5xl px-5 py-14" data-testid="wishlist-page">
      <h1 className="h-display text-4xl text-[var(--wine)]">{t("wishlist")}</h1>
      <Divider className="my-8 max-w-xs" />
      {!wishlist.length ? <p className="text-[var(--muted)]" data-testid="wishlist-empty">{t("wishEmpty")}</p> : (
        <ul className="grid grid-cols-2 gap-6 md:grid-cols-4">
          {wishlist.map((w) => (
            <li key={w.id} className="relative">
              <Link to={`/product/${w.slug}`} className="block overflow-hidden arch-soft border border-[var(--gold-line)] bg-[var(--cream)]">
                {w.image ? <img src={img(w.image)} alt={pick(w, "name")} loading="lazy" className="aspect-[3/4] w-full object-cover" /> : <div className="aspect-[3/4]" />}
              </Link>
              <button className="icon-btn absolute right-2 top-2 bg-[var(--bg)]/90" onClick={() => toggleWish(w)} aria-label={t("remove")} data-testid={`wishlist-remove-${w.slug}`}><Heart size={20} className="fill-[var(--gold-rich)] text-[var(--gold-rich)]" /></button>
              <p className="mt-2 font-medium">{pick(w, "name")}</p><p className="text-sm text-[var(--wine)]">{inr(w.price)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SizeGuidePage() {
  const { t } = useLang();
  return <Page eyebrow={t("policies")} title={t("sizeGuide")} testid="size-guide-page"><SizeGuideTable /></Page>;
}

export function ShippingReturns() {
  const { t } = useLang();
  return (
    <Page eyebrow={t("policies")} title={t("shipReturns")} testid="shipping-page">
      <h2>Shipping</h2>
      <ul>
        <li>We ship pan-India only, through trusted courier partners.</li>
        <li>Shipping is always charged separately. The exact charge is calculated at checkout from your delivery pincode and shown before you pay.</li>
        <li>Orders are dispatched in 1–3 working days. Your estimated delivery date is shown at checkout.</li>
        <li>You get email updates at every step — confirmed, packed, shipped, out for delivery and delivered — plus a tracking number.</li>
      </ul>
      <h2>Returns & exchanges</h2>
      <ul>
        <li>Returns accepted within 7 days of delivery for unused pieces with original tags and packaging.</li>
        <li>Custom-fitted or altered pieces and dupattas on sale are not returnable.</li>
        <li>To start a return, WhatsApp or email us with your order ID and a photo of the piece.</li>
        <li>Refunds go back to the original payment method within 5–7 working days after we receive the piece.</li>
      </ul>
      <h2>Payments</h2>
      <p>All payments are online via Razorpay (UPI, cards, net banking, wallets). We do not offer cash on delivery.</p>
    </Page>
  );
}

export function Privacy() {
  const { t } = useLang();
  return (
    <Page eyebrow={t("policies")} title={t("privacy")} testid="privacy-page">
      <p>Vastra Couture respects your privacy. This policy explains what we collect and why.</p>
      <h2>What we collect</h2>
      <ul><li>Name, email, mobile number and delivery address — only to process and deliver your order.</li><li>Order history and messages you send us.</li></ul>
      <h2>Payments</h2>
      <p>Payments are processed by Razorpay. We never see or store your card, UPI or bank details on our servers.</p>
      <h2>Sharing</h2>
      <p>We share your delivery details only with our courier partner (via Shiprocket) to ship your order. We never sell your data.</p>
      <h2>Retention & deletion</h2>
      <p>We keep order data only as long as needed for delivery, returns and legal requirements. Email us to delete your personal data — it will be permanently removed, not just hidden.</p>
      <h2>Wishlist & bag</h2>
      <p>Your wishlist and bag are saved only on your own device.</p>
      <h2>Contact</h2>
      <p>Questions? Write to vastracouture1994@gmail.com.</p>
    </Page>
  );
}

export function Terms() {
  const { t } = useLang();
  return (
    <Page eyebrow={t("policies")} title={t("terms")} testid="terms-page">
      <p>By shopping at Vastra Couture you agree to these terms.</p>
      <h2>Products</h2>
      <p>We try our best to show colours accurately; slight variation due to screens, lighting and handcrafting is natural and not a defect.</p>
      <h2>Pricing</h2>
      <p>All prices are in Indian Rupees and inclusive of applicable taxes. Shipping is charged separately at checkout. Prices and offers may change without notice; the price at the time of payment applies.</p>
      <h2>Orders</h2>
      <p>An order is confirmed only after successful online payment. If an item becomes unavailable after payment, we refund you in full.</p>
      <h2>Coupons</h2>
      <p>One coupon per order and one use per customer. Coupons cannot be exchanged for cash.</p>
      <h2>Governing law</h2>
      <p>These terms are governed by the laws of India.</p>
    </Page>
  );
}
