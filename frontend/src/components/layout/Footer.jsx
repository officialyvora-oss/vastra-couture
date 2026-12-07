import { useState } from "react";
import { Link } from "react-router-dom";
import { Instagram, Mail, Truck, RotateCcw, Lock, MapPin, Clock } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/Logo";
import { WhatsAppIcon } from "@/components/brand/BrandIcons";
import { useLang, Hi } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { api, errMsg, waLink } from "@/lib/api";

export function TrustStrip() {
  const { t } = useLang();
  const items = [[Truck, "trustShip", "trustShipD"], [RotateCcw, "trustReturn", "trustReturnD"], [WhatsAppIcon, "trustWa", "trustWaD"], [Lock, "trustSecure", "trustSecureD"]];
  return (
    <section className="border-y border-[var(--gold-line)] bg-[var(--cream)]" data-testid="trust-strip" aria-label="Why shop with us">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-5 py-8 md:grid-cols-4 lg:px-8">
        {items.map(([Icon, a, b]) => (
          <div key={a} className="flex items-start gap-3">
            <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--gold-line)] bg-[var(--bg)] text-[var(--gold-deep)]"><Icon size={22} strokeWidth={1.6} /></span>
            <div><p className="font-semibold leading-snug">{t(a)}</p><p className="text-sm text-[var(--muted)]">{t(b)}</p></div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Newsletter() {
  const { t } = useLang();
  const [email, setEmail] = useState("");
  const [hp, setHp] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast.error(t("badEmail"));
    setBusy(true);
    try { await api.post("/newsletter", { email, website: hp }); toast.success(t("newsOk")); setEmail(""); }
    catch (er) { toast.error(errMsg(er)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="flex w-full max-w-md gap-2" data-testid="newsletter-form">
      <label htmlFor="nl-email" className="sr-only">{t("newsPh")}</label>
      <input id="nl-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("newsPh")} className="field" data-testid="newsletter-email-input" />
      <input type="text" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} className="hidden" aria-hidden="true" name="website" />
      <button className="btn-gold shrink-0" disabled={busy} data-testid="newsletter-submit-btn">{t("newsCta")}</button>
    </form>
  );
}

export function StoreLocation({ compact = false }) {
  const { settings } = useStore();
  const addr = settings.store_address || "G-24, Ashima Arka Building, Ph-2, near Pebbal Bay, Ruchi Lifescape, Jatkhedi, Bhopal, Madhya Pradesh 462026";
  const q = encodeURIComponent(`Vastra Couture, ${addr}`);
  return (
    <section className={`mx-auto max-w-7xl px-5 lg:px-8 ${compact ? "" : "py-16"}`} data-testid="store-location">
      <div className="grid overflow-hidden rounded-xl border border-[var(--gold-line)] bg-white md:grid-cols-[1fr_1.4fr]">
        <div className="relative space-y-4 p-7 md:p-10">
          <div className="jaali absolute right-0 top-0 h-32 w-32" />
          <Hi k="store" />
          <h2 className="h-display text-3xl text-[var(--wine)] sm:text-4xl">Visit our boutique in Bhopal</h2>
          <p className="flex gap-3 text-[15px]"><MapPin size={22} strokeWidth={1.6} className="mt-0.5 shrink-0 text-[var(--gold-deep)]" /><span data-testid="store-address">{addr}</span></p>
          {settings.store_hours && <p className="flex gap-3 text-[15px]"><Clock size={22} strokeWidth={1.6} className="shrink-0 text-[var(--gold-deep)]" />{settings.store_hours}</p>}
          <p className="text-sm text-[var(--muted)]">Come try the pieces in person — chai pe milte hain!</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a href={`https://www.google.com/maps/search/?api=1&query=${q}`} target="_blank" rel="noopener noreferrer" className="btn-gold" data-testid="store-directions-btn"><MapPin size={18} /> Get directions</a>
            <a href={waLink(settings.whatsapp_number, "Hi! I'd like to visit the Vastra Couture boutique.")} target="_blank" rel="noopener noreferrer" className="btn-outline"><WhatsAppIcon size={18} /> WhatsApp us</a>
          </div>
        </div>
        <iframe title="Vastra Couture boutique location on Google Maps" src={`https://www.google.com/maps?q=${q}&output=embed`}
          className="h-[320px] w-full border-0 md:h-full md:min-h-[380px]" loading="lazy" referrerPolicy="no-referrer-when-downgrade" data-testid="store-map" />
      </div>
    </section>
  );
}

export function Footer() {
  const { t } = useLang();
  const { settings, categories } = useStore();
  const col = "space-y-1";
  const link = "flex min-h-[40px] items-center text-[15px] text-[var(--ink)] transition-colors duration-500 hover:text-[var(--gold-deep)]";
  const wa = settings.whatsapp_number;
  const help = [["/track", "Track order"], ["/shipping-returns", "Shipping, Returns & Exchange"], ["/fabric-care", "Fabric & Care Guide"], ["/faqs", "FAQs"],
    ...(settings.size_guide ? [["/size-guide", "Size Guide"]] : []), ["/contact", "Contact us"], ["/privacy-policy", "Privacy Policy"], ["/terms", "Terms & Conditions"]];
  return (
    <footer className="linen mt-16" data-testid="site-footer">
      <div className="block-border" />
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 md:grid-cols-4 lg:px-8">
        <div className="space-y-4">
          <div className="flex md:justify-start"><Logo /></div>
          <p className="text-sm text-[var(--muted)]">{t("footerNote")}</p>
          <ul className="space-y-1 text-[15px]">
            <li><a href="https://instagram.com/vastra_couture_24" target="_blank" rel="noopener noreferrer" className={`${link} gap-2`} data-testid="footer-instagram-link"><Instagram size={20} strokeWidth={1.75} aria-hidden="true" /> @vastra_couture_24</a></li>
            {wa && <li><a href={waLink(wa, "Hi Vastra Couture!")} target="_blank" rel="noopener noreferrer" className={`${link} gap-2`} data-testid="footer-whatsapp-link"><WhatsAppIcon size={20} /> +{wa.slice(0, 2)} {wa.slice(2, 7)} {wa.slice(7)}</a></li>}
            {settings.contact_email && <li><a href={`mailto:${settings.contact_email}`} className={`${link} gap-2`}><Mail size={20} strokeWidth={1.75} aria-hidden="true" /> {settings.contact_email}</a></li>}
          </ul>
        </div>
        <div><p className="eyebrow mb-3">{t("shopByCategory")}</p>
          <ul className={col}>
            <li><Link className={link} to="/shop">Shop all</Link></li>
            <li><Link className={link} to="/new-arrivals">New arrivals</Link></li>
            {categories.map((c) => <li key={c.slug}><Link className={link} to={`/category/${c.slug}`}>{c.name}</Link></li>)}
          </ul>
        </div>
        <div><p className="eyebrow mb-3">Help</p>
          <ul className={col}>{help.map(([to, label]) => <li key={to}><Link className={link} to={to} data-testid={`footer-link-${to.slice(1)}`}>{label}</Link></li>)}</ul>
        </div>
        <div className="space-y-3"><p className="eyebrow">{t("newsTitle")}</p><Newsletter />
          <p className="flex items-start gap-2 pt-3 text-sm text-[var(--muted)]"><MapPin size={18} strokeWidth={1.6} className="mt-0.5 shrink-0" /> {settings.store_address}</p>
        </div>
      </div>
      <div className="border-t border-[var(--gold-line)] px-5 py-4 text-center text-xs text-[var(--muted)]">
        © {new Date().getFullYear()} Vastra Couture · Moni Mishra · <span className="tagline text-sm">{t("tagline")}</span>
      </div>
    </footer>
  );
}
