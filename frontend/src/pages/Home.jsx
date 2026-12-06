import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Instagram } from "lucide-react";
import { api, waLink } from "@/lib/api";
import { useLang, OCCS } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { ProductGrid } from "@/components/shop/ProductCard";
import { TrustStrip, Newsletter } from "@/components/layout/Footer";
import { Divider, DiyaIcon, HangerIcon, TagIcon, NeedleIcon, WhatsAppIcon } from "@/components/brand/BrandIcons";

const HERO = "https://static.prod-images.emergentagent.com/jobs/e463c584-fae2-42e9-920b-b5c996427316/images/8ad3983b83c21f5a89a152f1c8936139ec94eba3eb5dbe5e6eff3d1b3bc29042.jpeg";
const OCC_IMG = {
  festive: "https://images.unsplash.com/photo-1677691257363-eebd2abeafec?crop=entropy&cs=srgb&fm=jpg&q=75&w=900",
  wedding: "https://images.unsplash.com/photo-1735052713120-2323c8ac72e9?crop=entropy&cs=srgb&fm=jpg&q=75&w=900",
  everyday: "https://images.unsplash.com/photo-1760287363878-1a09af715b80?crop=entropy&cs=srgb&fm=jpg&q=75&w=900",
};

export const SectionHead = ({ eyebrow, title, sub, action }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
    <div>
      {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
      <h2 className="h-display text-3xl text-[var(--wine)] sm:text-4xl">{title}</h2>
      {sub && <p className="mt-2 text-[var(--muted)]">{sub}</p>}
    </div>
    {action}
  </div>
);

export function EmptyCatalogue() {
  const { t } = useLang();
  const { settings } = useStore();
  return (
    <div className="card-soft relative overflow-hidden px-6 py-14 text-center" data-testid="empty-catalogue">
      <div className="jaali absolute inset-0" />
      <div className="relative mx-auto max-w-md space-y-3">
        <HangerIcon size={36} className="mx-auto text-[var(--gold-rich)]" />
        <p className="h-display text-2xl text-[var(--wine)]">{t("emptyCatalogue")}</p>
        <p className="text-[var(--muted)]">{t("emptyCatalogueSub")}</p>
        <a href={waLink(settings.whatsapp_number, "Hi! I'm looking for my dream dress.")} target="_blank" rel="noopener noreferrer" className="btn-outline mt-2" data-testid="empty-dm-btn"><WhatsAppIcon size={18} /> {t("dmCta")}</a>
      </div>
    </div>
  );
}

export default function Home() {
  const { t } = useLang();
  const { settings } = useStore();
  const [restocked, setRestocked] = useState(null);
  useEffect(() => {
    api.get("/products", { params: { badge: "restocked", limit: 6 } })
      .then(async (r) => {
        if (r.data.items.length) return setRestocked(r.data.items);
        const n = await api.get("/products", { params: { limit: 6 } });
        setRestocked(n.data.items);
      }).catch(() => setRestocked([]));
  }, []);

  return (
    <div data-testid="home-page">
      <section className="relative isolate overflow-hidden grain" data-testid="hero-section">
        <img src={HERO} alt="Woman in festive Indian ethnic wear" className="reveal absolute inset-0 -z-10 h-full w-full object-cover object-[72%_30%] md:object-[60%_35%]" fetchpriority="high" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#FDFBF7]/95 via-[#FDFBF7]/70 to-[#FDFBF7]/20 md:bg-gradient-to-r md:from-[#FDFBF7]/95 md:via-[#FDFBF7]/60 md:to-transparent" />
        <div className="mx-auto flex min-h-[78vh] max-w-7xl items-end px-5 py-16 md:items-center md:py-20 lg:px-8">
          <div className="max-w-xl">
            <p className="eyebrow fade-in mb-4 flex items-center gap-2"><DiyaIcon size={18} /> Vastra Couture · Moni Mishra</p>
            <h1 className="h-display fade-in d1 text-4xl text-[var(--wine)] sm:text-5xl lg:text-6xl" data-testid="hero-headline">{t("heroTitle")}</h1>
            <p className="fade-in d2 mt-5 text-base text-[var(--ink)] md:text-lg">{t("heroSub")}</p>
            <Link to="/shop" className="btn-gold fade-in d3 mt-8" data-testid="hero-cta-btn">{t("heroCta")} <ArrowRight size={18} /></Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8" data-testid="occasions-strip">
        <SectionHead eyebrow={t("occasions")} title={t("occTitle")} />
        <div className="no-scrollbar -mx-5 flex snap-x gap-4 overflow-x-auto px-5 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0">
          {OCCS.map((o) => (
            <Link key={o} to={`/occasion/${o}`} className="lift group block w-[72vw] shrink-0 snap-start md:w-auto" data-testid={`occasion-card-${o}`}>
              <div className="arch overflow-hidden border border-[var(--gold-line)]">
                <img src={OCC_IMG[o]} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover transition-transform duration-[1600ms] ease-out group-hover:scale-[1.03]" />
              </div>
              <p className="h-display mt-4 text-2xl text-[var(--wine)]">{t(`occ_${o}`)}</p>
              <p className="text-sm text-[var(--muted)]">{t(`occ_${o}_d`)}</p>
            </Link>
          ))}
        </div>
      </section>

      <Divider className="mx-auto max-w-5xl px-5" />

      <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8" data-testid="restocked-section">
        <SectionHead eyebrow={t("restocked")} title={t("restocked")} sub={t("restockedSub")}
          action={<Link to="/shop" className="nav-link flex min-h-[44px] items-center gap-1 font-semibold" data-testid="restocked-view-all">{t("viewAll")} <ArrowRight size={16} /></Link>} />
        {restocked === null ? <div className="h-40" /> : restocked.length ? <ProductGrid items={restocked} testid="restocked-grid" /> : <EmptyCatalogue />}
      </section>

      <section className="bg-[var(--cream)] py-16" data-testid="brand-icons-strip">
        <div className="mx-auto grid max-w-5xl grid-cols-2 gap-6 px-5 text-center md:grid-cols-4">
          {[[HangerIcon, "newArrivals", "/new-arrivals"], [TagIcon, "offers", "/shop?badge=festive"], [DiyaIcon, "festiveEdit", "/category/festive-wear"], [NeedleIcon, "handcrafted", "/about"]].map(([I, k, to]) => (
            <Link key={k} to={to} className="group flex min-h-[44px] flex-col items-center gap-2" data-testid={`brand-link-${k}`}>
              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--gold-line)] bg-[var(--bg)] text-[var(--ink)] transition-colors duration-500 group-hover:text-[var(--gold-deep)]"><I size={24} /></span>
              <span className="font-medium">{t(k)}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8" data-testid="customer-gallery">
        <SectionHead eyebrow="#VastraVibe" title={t("gallery")} sub={t("gallerySub")}
          action={<a href="https://instagram.com/vastra_couture_24" target="_blank" rel="noopener noreferrer" className="btn-outline" data-testid="gallery-instagram-btn"><Instagram size={18} /> @vastra_couture_24</a>} />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl border border-dashed border-[var(--gold-line)] bg-[var(--cream)] ${i % 2 ? "md:translate-y-6" : ""}`}>
              <div className="jaali absolute inset-0" />
              <span className="relative text-sm text-[var(--muted)]">{t("galleryPh")}</span>
            </div>
          ))}
        </div>
      </section>

      <TrustStrip />

      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-16 md:grid-cols-2 lg:px-8" data-testid="dm-newsletter-section">
        <div className="card-soft relative overflow-hidden p-8">
          <div className="jaali absolute -right-10 -top-10 h-48 w-48" />
          <WhatsAppIcon size={30} className="text-[#1F7A3A]" />
          <h2 className="h-display mt-4 text-3xl text-[var(--wine)]">{t("dmTitle")}</h2>
          <p className="mt-2 text-[var(--muted)]">{t("dmSub")}</p>
          <a href={waLink(settings.whatsapp_number, "Hi Moni! Mujhe dream dress chahiye.")} target="_blank" rel="noopener noreferrer" className="btn-gold mt-6" data-testid="home-whatsapp-cta">{t("dmCta")}</a>
        </div>
        <div className="flex flex-col justify-center gap-4 p-2">
          <p className="eyebrow">{t("newsTitle")}</p>
          <h2 className="h-display text-3xl text-[var(--wine)]">{t("newsTitle")}</h2>
          <Newsletter />
        </div>
      </section>
    </div>
  );
}
