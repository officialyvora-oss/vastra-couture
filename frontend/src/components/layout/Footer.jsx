import { useState } from "react";
import { Link } from "react-router-dom";
import { Instagram, Mail, Truck, RotateCcw, Lock } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/Logo";
import { WhatsAppIcon } from "@/components/brand/BrandIcons";
import { useLang, CATS } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { api, errMsg, waLink } from "@/lib/api";

export function TrustStrip() {
  const { t } = useLang();
  const items = [[Truck, "trustShip", "trustShipD"], [RotateCcw, "trustReturn", "trustReturnD"], [WhatsAppIcon, "trustWa", "trustWaD"], [Lock, "trustSecure", "trustSecureD"]];
  return (
    <section className="border-y border-[var(--gold-line)] bg-[var(--cream)]" data-testid="trust-strip">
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

export function Footer() {
  const { t } = useLang();
  const { settings } = useStore();
  const col = "space-y-1";
  const link = "flex min-h-[40px] items-center text-[15px] text-[var(--ink)] transition-colors duration-500 hover:text-[var(--gold-deep)]";
  return (
    <footer className="linen mt-16" data-testid="site-footer">
      <div className="block-border" />
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 md:grid-cols-4 lg:px-8">
        <div className="space-y-4">
          <div className="flex md:justify-start"><Logo /></div>
          <p className="text-sm text-[var(--muted)]">{t("footerNote")}</p>
          <div className="flex gap-1">
            <a href="https://instagram.com/vastra_couture_24" target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label="Instagram @vastra_couture_24" data-testid="footer-instagram-link"><Instagram size={20} strokeWidth={1.75} /></a>
            <a href={waLink(settings.whatsapp_number, "Hi Vastra Couture!")} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label="WhatsApp" data-testid="footer-whatsapp-link"><WhatsAppIcon size={20} /></a>
            {settings.contact_email && <a href={`mailto:${settings.contact_email}`} className="icon-btn" aria-label={t("email")}><Mail size={20} strokeWidth={1.75} /></a>}
          </div>
        </div>
        <div><p className="eyebrow mb-3">{t("shopByCategory")}</p>
          <ul className={col}>{CATS.map((c) => <li key={c}><Link className={link} to={`/category/${c}`}>{t(`cat_${c}`)}</Link></li>)}</ul>
        </div>
        <div><p className="eyebrow mb-3">{t("policies")}</p>
          <ul className={col}>
            {[["/track", "track"], ["/shipping-returns", "shipReturns"], ["/size-guide", "sizeGuide"], ["/contact", "contact"], ["/privacy-policy", "privacy"], ["/terms", "terms"]].map(([to, k]) => (
              <li key={to}><Link className={link} to={to} data-testid={`footer-link-${k}`}>{t(k)}</Link></li>))}
          </ul>
        </div>
        <div className="space-y-3"><p className="eyebrow">{t("newsTitle")}</p><Newsletter /></div>
      </div>
      <div className="border-t border-[var(--gold-line)] px-5 py-4 text-center text-xs text-[var(--muted)]">
        © {new Date().getFullYear()} Vastra Couture · Moni Mishra · {t("tagline")}
      </div>
    </footer>
  );
}
