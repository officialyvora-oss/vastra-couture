import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Search, ShoppingBag, Heart, Menu, X, ChevronDown, Truck } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Logo } from "@/components/brand/Logo";
import { HangerIcon, DiyaIcon, WhatsAppIcon } from "@/components/brand/BrandIcons";
import { useLang, CATS, OCCS } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { waLink } from "@/lib/api";

function LangToggle() {
  const { lang, setLang, t } = useLang();
  return (
    <button onClick={() => setLang(lang === "en" ? "hi" : "en")} data-testid="language-toggle-btn"
      className="min-h-[44px] rounded-full border border-[var(--gold-line)] px-3 text-sm font-medium transition-colors duration-500 hover:bg-[var(--beige)]"
      aria-label={lang === "en" ? "Switch to Hindi" : "Switch to English"}>
      {t("langToggle")}
    </button>
  );
}

function Dropdown({ label, items, testid }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button className="nav-link flex min-h-[44px] items-center gap-1 text-[15px] font-medium" aria-expanded={open}
        onClick={() => setOpen((o) => !o)} data-testid={testid}>
        {label} <ChevronDown size={16} strokeWidth={1.75} />
      </button>
      <div className={`absolute left-0 top-full z-50 w-56 pt-2 transition-opacity duration-500 ${open ? "visible opacity-100" : "invisible opacity-0"}`}>
        <div className="card-soft p-2 shadow-[0_8px_24px_-4px_rgba(181,137,28,0.18)]">
          {items.map(([to, text]) => (
            <Link key={to} to={to} onClick={() => setOpen(false)} data-testid={`nav-${to.replaceAll("/", "-").slice(1)}`}
              className="block rounded-lg px-3 py-2.5 text-[15px] transition-colors duration-500 hover:bg-[var(--cream)] hover:text-[var(--gold-deep)]">{text}</Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function SearchBar({ onClose }) {
  const { t } = useLang();
  const [q, setQ] = useState("");
  const nav = useNavigate();
  return (
    <form role="search" className="fade-in border-t border-[var(--gold-line)] bg-[var(--bg)] px-4 py-3"
      onSubmit={(e) => { e.preventDefault(); if (q.trim()) { nav(`/shop?q=${encodeURIComponent(q.trim())}`); onClose(); } }}>
      <div className="mx-auto flex max-w-3xl items-center gap-2">
        <label htmlFor="site-search" className="sr-only">{t("search")}</label>
        <input id="site-search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} maxLength={60}
          placeholder={t("searchPh")} className="field" data-testid="search-input" />
        <button type="submit" className="btn-gold !px-5" data-testid="search-submit-btn"><Search size={18} />{t("search")}</button>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t("close")} data-testid="search-close-btn"><X size={20} /></button>
      </div>
    </form>
  );
}

export function Header() {
  const { t } = useLang();
  const { count, setBagOpen, wishlist } = useStore();
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  useEffect(() => { setDrawer(false); setSearch(false); }, [loc.pathname, loc.search]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const cats = CATS.map((c) => [`/category/${c}`, t(`cat_${c}`)]);
  const occs = OCCS.map((o) => [`/occasion/${o}`, t(`occ_${o}`)]);

  return (
    <header className={`sticky top-0 z-40 linen transition-shadow duration-700 ${scrolled ? "shadow-[0_6px_20px_-12px_rgba(122,92,20,.35)]" : ""}`} data-testid="site-header">
      <div className="bg-[var(--beige)] px-4 py-1.5 text-center text-xs text-[var(--ink)]">
        <Truck size={14} className="mr-1 inline align-[-2px]" aria-hidden="true" /> {t("trustShip")} · {t("trustSecureD")}
      </div>
      <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-2 lg:flex lg:justify-between lg:px-8">
        <div className="flex items-center lg:hidden">
          <button className="icon-btn" onClick={() => setDrawer(true)} aria-label={t("menu")} data-testid="mobile-menu-btn"><Menu size={22} strokeWidth={1.75} /></button>
        </div>
        <Logo />
        <nav className="hidden items-center gap-7 lg:flex" aria-label="Main">
          <Dropdown label={t("shopByCategory")} items={cats} testid="nav-categories-btn" />
          <Dropdown label={t("occasions")} items={occs} testid="nav-occasions-btn" />
          <NavLink to="/new-arrivals" className="nav-link flex min-h-[44px] items-center text-[15px] font-medium" data-testid="nav-new-arrivals">{t("newArrivals")}</NavLink>
          <NavLink to="/about" className="nav-link flex min-h-[44px] items-center text-[15px] font-medium" data-testid="nav-about">{t("about")}</NavLink>
        </nav>
        <div className="flex items-center justify-end gap-0.5">
          <div className="hidden sm:block"><LangToggle /></div>
          <button className="icon-btn" onClick={() => setSearch((s) => !s)} aria-label={t("search")} aria-current={search} data-testid="search-toggle-btn"><Search size={20} strokeWidth={1.75} /></button>
          <Link to="/wishlist" className="icon-btn relative hidden sm:inline-flex" aria-label={`${t("wishlist")} (${wishlist.length})`} data-testid="wishlist-link">
            <Heart size={20} strokeWidth={1.75} />
            {wishlist.length > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--gold-rich)]" />}
          </Link>
          <button className="icon-btn relative" onClick={() => setBagOpen(true)} aria-label={`${t("bag")} (${count})`} data-testid="bag-open-btn">
            <ShoppingBag size={20} strokeWidth={1.75} />
            {count > 0 && <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--wine)] px-1 text-[11px] font-semibold text-white" data-testid="bag-count">{count}</span>}
          </button>
        </div>
      </div>
      {search && <SearchBar onClose={() => setSearch(false)} />}

      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetContent side="left" className="w-[86vw] max-w-sm overflow-y-auto border-r border-[var(--gold-line)] bg-[var(--bg)] p-0" data-testid="mobile-drawer">
          <SheetTitle className="sr-only">{t("menu")}</SheetTitle>
          <div className="linen flex flex-col items-center px-5 pb-4 pt-6"><Logo compact /></div>
          <div className="block-border" />
          <div className="space-y-6 px-5 py-5">
            <div className="flex items-center justify-between"><span className="eyebrow">{t("shopByCategory")}</span><LangToggle /></div>
            <ul className="-mt-3 space-y-0.5">
              <li><Link to="/shop" className="flex min-h-[44px] items-center text-base" data-testid="drawer-shop-all">{t("shopAll")}</Link></li>
              {cats.map(([to, text]) => <li key={to}><Link to={to} className="flex min-h-[44px] items-center text-base" data-testid={`drawer-${to.split("/").pop()}`}>{text}</Link></li>)}
            </ul>
            <div><span className="eyebrow">{t("occasions")}</span>
              <ul className="mt-1 space-y-0.5">
                {occs.map(([to, text]) => <li key={to}><Link to={to} className="flex min-h-[44px] items-center text-base" data-testid={`drawer-occ-${to.split("/").pop()}`}>{text}</Link></li>)}
              </ul>
            </div>
            <ul className="space-y-0.5 border-t border-[var(--gold-line)] pt-4">
              <li><Link to="/new-arrivals" className="flex min-h-[44px] items-center gap-3"><HangerIcon size={20} />{t("newArrivals")}</Link></li>
              <li><Link to="/about" className="flex min-h-[44px] items-center gap-3"><DiyaIcon size={20} />{t("about")}</Link></li>
              <li><Link to="/wishlist" className="flex min-h-[44px] items-center gap-3"><Heart size={20} strokeWidth={1.75} />{t("wishlist")}</Link></li>
              <li><Link to="/track" className="flex min-h-[44px] items-center gap-3"><Truck size={20} strokeWidth={1.75} />{t("track")}</Link></li>
            </ul>
            <p className="rounded-xl bg-[var(--cream)] p-4 text-sm text-[var(--muted)]">{t("footerNote")}</p>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}

export function WhatsAppFloat() {
  const { settings } = useStore();
  const { t } = useLang();
  return (
    <a href={waLink(settings.whatsapp_number, "Hi Vastra Couture! I need help with my dream dress.")} target="_blank" rel="noopener noreferrer"
      className="fixed bottom-4 right-4 z-30 flex min-h-[48px] items-center gap-2 rounded-full border border-[var(--gold-rich)] bg-[var(--bg)] px-4 text-sm font-semibold text-[var(--ink)] shadow-[0_8px_24px_-6px_rgba(122,92,20,.35)] transition-colors duration-500 hover:bg-[var(--beige)] md:hidden"
      aria-label={t("dmCta")} data-testid="whatsapp-float-btn">
      <WhatsAppIcon size={22} className="text-[#1F7A3A]" /> DM
    </a>
  );
}
