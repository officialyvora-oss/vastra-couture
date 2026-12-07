import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { Heart, Ruler, Truck, RotateCcw, Lock, ZoomIn, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { api, img, inr, errMsg } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { Badge, ProductGrid } from "@/components/shop/ProductCard";
import { SizeGuideTable } from "@/components/shop/SizeGuideTable";
import { Reviews, Stars } from "@/components/shop/Reviews";
import { Divider, WhatsAppIcon } from "@/components/brand/BrandIcons";
import { waLink } from "@/lib/api";
import NotFound from "@/pages/NotFound";

function Gallery({ images, alt }) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const [hover, setHover] = useState(false);
  const [touchX, setTouchX] = useState(null);
  useEffect(() => setI(0), [images]);
  const go = (d) => setI((x) => (x + d + images.length) % images.length);
  if (!images.length) return <div className="arch-soft aspect-[3/4] border border-[var(--gold-line)] bg-[var(--cream)] relative overflow-hidden"><div className="jaali absolute inset-0" /></div>;
  return (
    <div className="space-y-3" data-testid="product-gallery">
      <div className="relative overflow-hidden arch-soft border border-[var(--gold-line)] bg-[var(--cream)]"
        onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
        onTouchEnd={(e) => { if (touchX === null) return; const dx = e.changedTouches[0].clientX - touchX; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); setTouchX(null); }}>
        <button className="block w-full cursor-zoom-in" onClick={() => setZoom(true)} aria-label="Zoom image" data-testid="gallery-zoom-btn"
          onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`); }}
          onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
          <img key={images[i]} src={img(images[i])} alt={alt} className="reveal aspect-[3/4] w-full object-cover transition-transform duration-700 ease-out"
            style={{ transformOrigin: origin, transform: hover ? "scale(1.6)" : "none" }} />
        </button>
        <span className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-[var(--bg)]/90 px-3 py-1 text-xs"><ZoomIn size={16} /> Zoom</span>
        {images.length > 1 && <>
          <button className="icon-btn absolute left-2 top-1/2 -translate-y-1/2 bg-[var(--bg)]/90" onClick={() => go(-1)} aria-label="Previous image" data-testid="gallery-prev-btn"><ChevronLeft size={22} /></button>
          <button className="icon-btn absolute right-2 top-1/2 -translate-y-1/2 bg-[var(--bg)]/90" onClick={() => go(1)} aria-label="Next image" data-testid="gallery-next-btn"><ChevronRight size={22} /></button>
        </>}
      </div>
      {images.length > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {images.map((m, k) => (
            <button key={m} onClick={() => setI(k)} aria-label={`Image ${k + 1}`} aria-current={i === k}
              className={`h-20 w-16 shrink-0 overflow-hidden rounded-lg border transition-opacity duration-500 ${i === k ? "border-[var(--gold-deep)]" : "border-[var(--gold-line)] opacity-70"}`} data-testid={`gallery-thumb-${k}`}>
              <img src={img(m)} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      <Dialog open={zoom} onOpenChange={setZoom}>
        <DialogContent className="max-w-3xl border-[var(--gold-line)] bg-[var(--bg)] p-2" data-testid="gallery-zoom-dialog">
          <DialogTitle className="sr-only">{alt}</DialogTitle>
          <div className="max-h-[85vh] overflow-auto"><img src={img(images[i])} alt={alt} className="w-full min-w-[140%] md:min-w-0" /></div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function Product() {
  const { slug } = useParams();
  const { t, pick } = useLang();
  const { addItem, setBagOpen, wishlist, toggleWish, syncCart, settings, categories } = useStore();
  const nav = useNavigate();
  const [p, setP] = useState(null);
  const [missing, setMissing] = useState(false);
  const [color, setColor] = useState(null);
  const [size, setSize] = useState("");
  const [qty] = useState(1);
  const [guide, setGuide] = useState(false);
  const [busy, setBusy] = useState("");
  const [sizeErr, setSizeErr] = useState(false);

  const load = () => api.get(`/products/${slug}`).then((r) => { setP(r.data); setColor((c) => c && r.data.colors.some((x) => x.name === c) ? c : r.data.colors[0]?.name); })
    .catch(() => setMissing(true));
  useEffect(() => { setP(null); setSize(""); setMissing(false); load(); window.scrollTo(0, 0); /* eslint-disable-next-line */ }, [slug]);

  const colorObj = useMemo(() => p?.colors.find((c) => c.name === color) || p?.colors[0], [p, color]);
  const variant = p?.variants.find((v) => v.color === color && v.size === size);
  const sizes = p?.sizes || [];
  if (missing) return <NotFound />;
  if (!p) return <div className="mx-auto h-[70vh] max-w-7xl" />;

  const stockMsg = !variant ? null : variant.state === "out" ? ["outOfStock", "text-[var(--warn)]"] :
    variant.state === "low" ? [t("onlyLeft", { n: variant.left }), "text-[var(--warn)]"] : ["inStock", "text-[var(--ok)]"];

  const act = async (kind) => {
    if (!variant) { setSizeErr(true); toast.error(t("selectSize")); return; }
    setBusy(kind);
    try {
      const item = { product_id: p.id, variant_id: variant.id, qty };
      const d = await syncCart([item]);
      const line = d.lines[0];
      if (!line) { toast.error(t("outOfStock")); load(); return; }
      const entry = { ...item, qty: line.qty, max: line.available, slug: p.slug, name: p.name, name_hi: p.name_hi, color: variant.color, size: variant.size, price: line.price, image: colorObj?.images?.[0] };
      if (kind === "buy") { nav("/checkout", { state: { buyNow: entry } }); return; }
      addItem(entry);
      toast.success(t("added"), { action: { label: t("bag"), onClick: () => setBagOpen(true) } });
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };
  const saved = wishlist.some((w) => w.id === p.id);

  return (
    <div className="mx-auto max-w-7xl px-5 py-8 lg:px-8" data-testid="product-page">
      <nav className="mb-6 text-sm text-[var(--muted)]" aria-label="Breadcrumb">
        <Link to="/shop" className="hover:text-[var(--gold-deep)]">{t("shopAll")}</Link> / <Link to={`/category/${p.category}`} className="hover:text-[var(--gold-deep)]">{categories.find((c) => c.slug === p.category)?.name || "Collection"}</Link>
      </nav>
      <div className="grid gap-10 md:grid-cols-2 lg:gap-16">
        <Gallery images={colorObj?.images || []} alt={pick(p, "name")} />
        <div className="space-y-6 md:sticky md:top-32 md:self-start">
          <div className="space-y-3">
            <Badge badge={p.badge} />
            <h1 className="h-display text-3xl text-[var(--wine)] sm:text-4xl" data-testid="product-name">{pick(p, "name")}</h1>
            {p.rating.count > 0 && <a href="#reviews" onClick={(e) => { e.preventDefault(); document.querySelector("[data-testid=reviews-section]")?.scrollIntoView({ behavior: "smooth" }); }} className="flex min-h-[32px] items-center gap-2 text-sm"><Stars value={p.rating.avg} size={16} /> {p.rating.count} review{p.rating.count > 1 ? "s" : ""}</a>}
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-semibold" data-testid="product-price">{inr(p.price)}</span>
              {p.mrp > p.price && <span className="text-[var(--muted)] line-through">{inr(p.mrp)}</span>}
              <span className="text-sm text-[var(--muted)]">incl. taxes, shipping extra</span>
            </div>
          </div>
          <div>
            <p className="label">{t("colour")}: <b className="font-semibold text-[var(--ink)]">{pick(colorObj, "name")}</b></p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("colour")}>
              {p.colors.map((c) => (
                <button key={c.name} role="radio" aria-checked={color === c.name} aria-label={pick(c, "name")} onClick={() => { setColor(c.name); setSize(""); }}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border transition-shadow duration-500 ${color === c.name ? "border-[var(--gold-deep)] ring-2 ring-[var(--gold-line)]" : "border-[var(--gold-line)]"}`} data-testid={`color-swatch-${c.name}`}>
                  <span className="h-7 w-7 rounded-full border border-black/10" style={{ background: c.hex }} />
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <p className="label !mb-0">{t("size")}</p>
              {settings.size_guide && p.show_size_guide && <button className="flex min-h-[44px] items-center gap-1 text-sm font-semibold text-[var(--gold-deep)]" onClick={() => setGuide(true)} data-testid="size-guide-btn"><Ruler size={18} /> {t("sizeGuide")}</button>}
            </div>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("size")} aria-invalid={sizeErr}>
              {sizes.map((s) => {
                const v = p.variants.find((x) => x.color === color && x.size === s);
                const out = !v || v.state === "out";
                return (
                  <button key={s} role="radio" aria-checked={size === s} disabled={out} onClick={() => { setSize(s); setSizeErr(false); }}
                    className={`min-h-[44px] min-w-[52px] rounded-full border px-4 text-sm transition-colors duration-500 ${size === s ? "border-[var(--gold-deep)] bg-[var(--beige)] font-semibold" : "border-[var(--gold-line)] bg-white hover:bg-[var(--cream)]"} ${out ? "cursor-not-allowed text-[var(--muted)] line-through opacity-60" : ""}`}
                    data-testid={`size-option-${s}`}>{s}</button>
                );
              })}
            </div>
            {sizeErr && <p className="mt-2 text-sm text-[var(--warn)]" role="alert">{t("selectSize")}</p>}
            {stockMsg && <p className={`mt-2 text-sm font-semibold ${stockMsg[1]}`} data-testid="stock-status" aria-live="polite">{stockMsg[0].includes(" ") ? stockMsg[0] : t(stockMsg[0])}</p>}
          </div>
          <div className="grid grid-cols-[1fr_1fr_auto] gap-3">
            <button className="btn-outline" onClick={() => act("add")} disabled={!!busy || variant?.state === "out"} data-testid="add-to-bag-btn">{busy === "add" ? t("processing") : t("addToBag")}</button>
            <button className="btn-gold" onClick={() => act("buy")} disabled={!!busy || variant?.state === "out"} data-testid="buy-now-btn">{busy === "buy" ? t("processing") : t("buyNow")}</button>
            <button className="icon-btn border border-[var(--gold-line)]" aria-label={t("saveWish")} aria-pressed={saved} data-testid="product-wishlist-btn"
              onClick={() => toggleWish({ id: p.id, slug: p.slug, name: p.name, name_hi: p.name_hi, price: p.price, image: colorObj?.images?.[0] })}>
              <Heart size={24} strokeWidth={1.75} className={saved ? "fill-[var(--gold-rich)] text-[var(--gold-rich)]" : ""} />
            </button>
          </div>
          <ul className="space-y-3 rounded-xl bg-[var(--cream)] p-4 text-sm" data-testid="delivery-info">
            <li className="flex gap-3"><Truck size={20} strokeWidth={1.6} className="shrink-0 text-[var(--gold-deep)]" /> {t("deliveryInfoD")}</li>
            <li className="flex gap-3"><RotateCcw size={20} strokeWidth={1.6} className="shrink-0 text-[var(--gold-deep)]" /> <Link to="/shipping-returns" className="underline underline-offset-4">{t("shipReturns")}</Link></li>
            <li className="flex gap-3"><Lock size={20} strokeWidth={1.6} className="shrink-0 text-[var(--gold-deep)]" /> {t("trustSecureD")}</li>
          </ul>
          <Accordion type="multiple" defaultValue={["details"]} className="border-t border-[var(--gold-line)]">
            <AccordionItem value="details" className="border-[var(--gold-line)]">
              <AccordionTrigger className="min-h-[48px] text-base" data-testid="accordion-details">{t("details")}</AccordionTrigger>
              <AccordionContent className="whitespace-pre-line text-[15px] text-[var(--muted)]">{pick(p, "description") || "—"}</AccordionContent>
            </AccordionItem>
            <AccordionItem value="fabric" className="border-[var(--gold-line)]">
              <AccordionTrigger className="min-h-[48px] text-base" data-testid="accordion-fabric">{t("fabricCare")}</AccordionTrigger>
              <AccordionContent className="space-y-2 text-[15px] text-[var(--muted)]">
                <p><b className="font-semibold text-[var(--ink)]">{t("fabric")}:</b> {pick(p, "fabric") || "—"}</p>
                <p className="whitespace-pre-line"><b className="font-semibold text-[var(--ink)]">{t("care")}:</b> {pick(p, "care") || "Dry clean recommended."}</p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          <a href={waLink(settings.whatsapp_number, `Hi! I have a question about ${p.name}`)} target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[var(--ink)] hover:text-[var(--gold-deep)]" data-testid="product-whatsapp-link">
            <WhatsAppIcon size={20} className="text-[#1F7A3A]" /> {t("dmTitle")}
          </a>
        </div>
      </div>
      {p.matching.length > 0 && (
        <section className="mt-20" data-testid="matching-section">
          <Divider motif="hanger" className="mb-10" />
          <h2 className="h-display mb-8 text-3xl text-[var(--wine)]">{t("completeLook")}</h2>
          <ProductGrid items={p.matching.slice(0, 3)} testid="matching-grid" />
        </section>
      )}
      <Reviews slug={p.slug} rating={p.rating} />
      <Dialog open={guide} onOpenChange={setGuide}>
        <DialogContent className="max-w-xl border-[var(--gold-line)] bg-[var(--bg)]" data-testid="size-guide-modal">
          <DialogTitle className="h-display text-2xl text-[var(--wine)]">{t("sizeGuide")}</DialogTitle>
          <SizeGuideTable guide={settings.size_guide} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
