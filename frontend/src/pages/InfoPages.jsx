import { useState } from "react";
import { Link } from "react-router-dom";
import { Heart, Instagram, Mail } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, img, inr, waLink } from "@/lib/api";
import { useLang, Hi } from "@/lib/i18n";
import { Navigate } from "react-router-dom";
import { useStore } from "@/lib/store";
import { Divider, DiyaIcon, SpoolIcon, NeedleIcon, WhatsAppIcon } from "@/components/brand/BrandIcons";
import { SizeGuideTable } from "@/components/shop/SizeGuideTable";
import { StoreLocation } from "@/components/layout/Footer";

const Page = ({ hi, title, children, testid }) => (
  <div className="mx-auto max-w-3xl px-5 py-14" data-testid={testid}>
    {hi && <Hi k={hi} className="mb-1" />}
    <h1 className="h-display text-4xl text-[var(--wine)] sm:text-5xl">{title}</h1>
    <Divider className="my-8 max-w-xs" />
    <div className="prose-vc fade-in text-[var(--ink)]">{children}</div>
  </div>
);

export function About() {
  const { t } = useLang();
  return (
    <div className="mx-auto max-w-3xl px-5 py-14 text-center" data-testid="about-page">
      <DiyaIcon size={36} className="mx-auto text-[var(--gold-rich)]" />
      <Hi k="about" className="mt-4 text-lg" />
      <h1 className="h-display mt-1 text-4xl text-[var(--wine)] sm:text-5xl">A small boutique with a big dream</h1>
      <p className="tagline mt-3 text-xl">{t("tagline")}</p>
      <Divider className="mx-auto my-8 max-w-xs" />
      <div className="prose-vc space-y-4 text-left" data-testid="about-placeholder">
        <p>[Placeholder] The Vastra Couture story will live here soon — Moni Mishra will share, in her own words, how this journey began.</p>
        <p>Till then, bas itna jaan lijiye: every piece is handpicked, honouring tradition and staying kind to your pocket.</p>
      </div>
      <div className="mt-12 grid gap-6 sm:grid-cols-2">
        {[[NeedleIcon, "handcrafted", "Embroidery, gota and zari — the little details that make the difference."],
          [SpoolIcon, "ourCraft", "Working with artisans and weavers across India."]].map(([I, k, d]) => (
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
        <Hi k="contact" className="mb-1" />
        <h1 className="h-display text-4xl text-[var(--wine)]">{t("contactTitle")}</h1>
        <p className="mt-3 text-[var(--muted)]">{t("dmSub")}</p>
        <div className="mt-8 space-y-2">
          <a href={waLink(settings.whatsapp_number, "Hi Vastra Couture!")} target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] items-center gap-3"><WhatsAppIcon size={22} className="text-[#1F7A3A]" /> {settings.whatsapp_number ? `+${settings.whatsapp_number}` : "WhatsApp"}</a>
          <a href="https://instagram.com/vastra_couture_24" target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] items-center gap-3" data-testid="contact-instagram-link"><Instagram size={22} strokeWidth={1.6} aria-hidden="true" /> @vastra_couture_24</a>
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
      <div className="md:col-span-2 -mx-5 lg:-mx-8"><StoreLocation compact /></div>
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
  const { settings } = useStore();
  if (settings.size_guide === undefined) return null;
  if (settings.size_guide === null) return <Navigate to="/404" replace />;
  return <Page hi="trust" title={t("sizeGuide")} testid="size-guide-page"><SizeGuideTable guide={settings.size_guide} /></Page>;
}

export function FabricCare() {
  return (
    <Page hi="care" title="Fabric & Care Guide" testid="fabric-care-page">
      <p>Ethnic wear is made to be loved for years. Thoda sa pyaar, aur aapke pieces naye jaise rahenge.</p>
      <h2>Cotton & mul</h2><ul><li>Gentle hand wash in cold water, separately for the first wash.</li><li>Dry in shade, inside out, to protect colours.</li><li>Medium iron while slightly damp.</li></ul>
      <h2>Rayon & modal</h2><ul><li>Hand wash cold with mild detergent; do not wring.</li><li>Dry flat or on a hanger in shade.</li><li>Low-heat iron on the reverse side.</li></ul>
      <h2>Chanderi, silk & tissue</h2><ul><li>Dry clean only.</li><li>Store wrapped in a soft cotton or muslin cloth, away from direct sunlight.</li><li>Refold every few months to avoid permanent creases.</li></ul>
      <h2>Georgette, chiffon & organza</h2><ul><li>Dry clean recommended; spot clean gently if needed.</li><li>Steam instead of ironing to protect delicate weaves.</li></ul>
      <h2>Zari, gota patti & embroidery</h2><ul><li>Dry clean only. Never scrub or wring embellished areas.</li><li>Iron on the reverse side with a cloth in between.</li><li>Keep perfume and deodorant away from zari to prevent tarnishing.</li></ul>
      <p>Each product page also lists its own fabric and care instructions — always follow those first.</p>
    </Page>
  );
}

export function Faqs() {
  const qa = [
    ["How long does delivery take?", "Orders are dispatched in 1–3 working days. You will see an estimated delivery date at checkout, based on your pincode."],
    ["How much is shipping?", "Shipping is charged separately and calculated at checkout from your delivery pincode, before you pay."],
    ["Do you offer cash on delivery?", "No. We accept only secure online payments via Razorpay — UPI, credit and debit cards, net banking and wallets."],
    ["Can I return or exchange a piece?", "Yes, within 7 days of delivery for unused pieces with original tags. See our Shipping, Returns & Exchange policy for details."],
    ["How do I track my order?", "Use the Track order page with your order ID and email. You also get email updates at every step."],
    ["Can I see the pieces in person?", "Of course! Visit our boutique in Bhopal — the address and map are on the Contact page."],
    ["I'm confused about size or colour. Can you help?", "Bilkul! Message us on WhatsApp and we'll help you choose your dream dress."],
  ];
  return (
    <Page hi="faq" title="Frequently asked questions" testid="faqs-page">
      <dl className="space-y-6">{qa.map(([q, a]) => <div key={q}><dt className="h-sub text-xl text-[var(--wine)]">{q}</dt><dd className="mt-1 text-[var(--ink)]">{a}</dd></div>)}</dl>
    </Page>
  );
}

export function ShippingReturns() {
  const { t } = useLang();
  return (
    <Page hi="trust" title="Shipping, Returns & Exchange" testid="shipping-page">
      <h2>Shipping</h2>
      <ul>
        <li>We ship pan-India only, through trusted courier partners.</li>
        <li>Shipping is always charged separately. The exact charge is calculated at checkout from your delivery pincode and shown before you pay.</li>
        <li>Orders are dispatched in 1–3 working days. Your estimated delivery date is shown at checkout.</li>
        <li>You get email updates at every step — confirmed, packed, shipped, out for delivery and delivered — plus a tracking number.</li>
      </ul>
      <h2>Returns & exchange</h2>
      <ul>
        <li>Returns accepted within 7 days of delivery for unused pieces with original tags and packaging.</li>
        <li>Custom-fitted or altered pieces and dupattas on sale are not returnable.</li>
        <li>To start a return or exchange, WhatsApp or email us with your order ID and a photo of the piece.</li>
        <li>Exchanges for a different size or colour are subject to availability; we ship the new piece once the original reaches us.</li>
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
    <Page hi="trust" title={t("privacy")} testid="privacy-page">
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
    <Page hi="trust" title={t("terms")} testid="terms-page">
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
