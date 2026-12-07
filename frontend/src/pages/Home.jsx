import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { api, img, waLink } from "@/lib/api";
import { useLang, OCCS, Hi } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { ProductGrid } from "@/components/shop/ProductCard";
import { TrustStrip, Newsletter, StoreLocation } from "@/components/layout/Footer";
import { Divider, DiyaIcon, HangerIcon, TagIcon, NeedleIcon, SpoolIcon, WhatsAppIcon } from "@/components/brand/BrandIcons";
import { LOGO_GOLD } from "@/components/brand/Logo";

const OCC_ICON = { festive: DiyaIcon, wedding: TagIcon, everyday: HangerIcon };

export const SectionHead = ({ hi, title, sub, action }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
    <div>
      {hi && <Hi k={hi} className="mb-1" />}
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

const ViewAll = ({ to, testid }) => <Link to={to} className="nav-link flex min-h-[44px] items-center gap-1 font-semibold" data-testid={testid}>View all <ArrowRight size={16} /></Link>;

function Hero() {
  const { t } = useLang();
  const { settings } = useStore();
  const photo = settings.hero_image;
  return (
    <section className={`relative isolate overflow-hidden ${photo ? "grain" : "bg-[var(--cream)]"}`} data-testid="hero-section">
      {photo ? <>
        <img src={img(photo)} alt="" className="reveal absolute inset-0 -z-10 h-full w-full object-cover" fetchpriority="high" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#FDFBF7]/95 via-[#FDFBF7]/70 to-[#FDFBF7]/20 md:bg-gradient-to-r md:from-[#FDFBF7]/95 md:via-[#FDFBF7]/60 md:to-transparent" />
      </> : <div className="jaali absolute inset-y-0 right-0 -z-10 hidden w-[38%] md:block" />}
      <div className={`mx-auto flex min-h-[72vh] max-w-7xl flex-col justify-center gap-10 px-5 py-16 lg:px-8 ${photo ? "" : "md:flex-row md:items-center md:justify-between"}`}>
        <div className="max-w-2xl">
          <Hi k="welcome" className="fade-in mb-3 text-lg" />
          <h1 className="h-display fade-in d1 text-5xl text-[var(--wine)] sm:text-6xl lg:text-7xl" data-testid="hero-headline">
            Where <span className="italic-none text-[var(--gold-rich)]">Tradition</span><br />meets <span className="text-[var(--gold-rich)]">Elegance</span>
          </h1>
          <Divider className="fade-in d2 my-6 max-w-xs" />
          <p className="fade-in d2 text-base text-[var(--ink)] md:text-lg">{t("heroSub")}</p>
          <Link to="/shop" className="btn-gold fade-in d3 mt-8" data-testid="hero-cta-btn">{t("heroCta")} <ArrowRight size={18} /></Link>
        </div>
        {!photo && (
          <div className="fade-in d2 hidden shrink-0 md:block">
            <div className="arch flex h-[420px] w-[340px] items-center justify-center border border-[var(--gold-line)] bg-[var(--bg)] p-10 shadow-[0_20px_50px_-24px_rgba(122,92,20,.45)]">
              <img src={LOGO_GOLD} alt="" aria-hidden="true" className="w-full" />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function Row({ hi, title, sub, params, to, testid }) {
  const [items, setItems] = useState(null);
  useEffect(() => { api.get("/products", { params: { limit: 6, ...params } }).then((r) => setItems(r.data.items)).catch(() => setItems([])); /* eslint-disable-next-line */ }, []);
  if (!items?.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-5 py-14 lg:px-8" data-testid={testid}>
      <SectionHead hi={hi} title={title} sub={sub} action={<ViewAll to={to} testid={`${testid}-view-all`} />} />
      <ProductGrid items={items} testid={`${testid}-grid`} />
    </section>
  );
}

export default function Home() {
  const { t } = useLang();
  const { settings, categories } = useStore();
  const [hasProducts, setHasProducts] = useState(null);
  useEffect(() => { api.get("/products", { params: { limit: 1 } }).then((r) => setHasProducts(r.data.total > 0)).catch(() => setHasProducts(false)); }, []);
  const CAT_ICONS = [HangerIcon, NeedleIcon, SpoolIcon, TagIcon, DiyaIcon];

  return (
    <div data-testid="home-page">
      <Hero />

      <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8" data-testid="occasions-strip">
        <SectionHead hi="occasions" title={t("occTitle")} />
        <div className="no-scrollbar -mx-5 flex snap-x gap-4 overflow-x-auto px-5 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0">
          {OCCS.map((o) => {
            const I = OCC_ICON[o];
            return (
              <Link key={o} to={`/occasion/${o}`} className="lift group relative block w-[72vw] shrink-0 snap-start overflow-hidden arch-soft border border-[var(--gold-line)] bg-white px-6 pb-8 pt-12 text-center md:w-auto" data-testid={`occasion-card-${o}`}>
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[var(--gold-line)] bg-[var(--cream)] text-[var(--gold-deep)] transition-colors duration-700 group-hover:bg-[var(--beige)]"><I size={28} /></span>
                <Hi k={o} className="mt-5 text-xl" />
                <p className="h-display mt-1 text-2xl text-[var(--wine)]">{t(`occ_${o}`)}</p>
                <p className="mt-1 text-sm text-[var(--muted)]">{t(`occ_${o}_d`)}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {categories.length > 0 && (
        <section className="bg-[var(--cream)] py-14" data-testid="featured-collections">
          <div className="mx-auto max-w-7xl px-5 lg:px-8">
            <SectionHead hi="collections" title="Featured collections" action={<ViewAll to="/shop" testid="collections-view-all" />} />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {categories.map((c, i) => {
                const I = CAT_ICONS[i % CAT_ICONS.length];
                return (
                  <Link key={c.slug} to={`/category/${c.slug}`} className="lift flex min-h-[44px] items-center gap-3 rounded-xl border border-[var(--gold-line)] bg-[var(--bg)] px-4 py-4" data-testid={`collection-${c.slug}`}>
                    <I size={24} className="shrink-0 text-[var(--gold-deep)]" /><span className="font-medium">{c.name}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {hasProducts === false && <div className="mx-auto max-w-7xl px-5 py-14 lg:px-8"><EmptyCatalogue /></div>}
      {hasProducts && <>
        <Row hi="newArrivals" title="New arrivals" sub="Fresh from Moni's racks" params={{ sort: "new" }} to="/new-arrivals" testid="new-arrivals-row" />
        <Divider className="mx-auto max-w-5xl px-5" />
        <Row hi="bestsellers" title="Bestsellers" sub="Sabki favourite picks" params={{ sort: "best" }} to="/shop?sort=best" testid="bestsellers-row" />
        <Row hi="restocked" title={t("restocked")} sub={t("restockedSub")} params={{ badge: "restocked" }} to="/shop?badge=restocked" testid="restocked-section" />
      </>}

      <StoreLocation />
      <TrustStrip />

      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-16 md:grid-cols-2 lg:px-8" data-testid="dm-newsletter-section">
        <div className="card-soft relative overflow-hidden p-8">
          <div className="jaali absolute -right-10 -top-10 h-48 w-48" />
          <Hi k="dm" />
          <h2 className="h-display mt-1 text-3xl text-[var(--wine)]">{t("dmTitle")}</h2>
          <p className="mt-2 text-[var(--muted)]">{t("dmSub")}</p>
          <a href={waLink(settings.whatsapp_number, "Hi Moni! Mujhe dream dress chahiye.")} target="_blank" rel="noopener noreferrer" className="btn-gold mt-6" data-testid="home-whatsapp-cta"><WhatsAppIcon size={18} /> {t("dmCta")}</a>
        </div>
        <div className="flex flex-col justify-center gap-4 p-2">
          <p className="eyebrow">Newsletter</p>
          <h2 className="h-display text-3xl text-[var(--wine)]">{t("newsTitle")}</h2>
          <Newsletter />
        </div>
      </section>
    </div>
  );
}
