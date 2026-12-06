import { useState } from "react";
import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { img, inr } from "@/lib/api";

export const Badge = ({ badge }) => {
  const { t } = useLang();
  if (!badge) return null;
  return <span className="tag-badge" data-testid={`badge-${badge}`}>{t(`badge_${badge}`)}</span>;
};

export function ProductCard({ p, index = 0 }) {
  const { pick, t } = useLang();
  const { wishlist, toggleWish } = useStore();
  const [ci, setCi] = useState(0);
  const [hover, setHover] = useState(false);
  const color = p.colors?.[ci] || {};
  const [a, b] = color.images || [];
  const saved = wishlist.some((w) => w.id === p.id);
  return (
    <article className="group fade-in" style={{ animationDelay: `${Math.min(index, 8) * 90}ms` }} data-testid={`product-card-${p.slug}`}>
      <div className="relative">
        <Link to={`/product/${p.slug}`} className="block overflow-hidden arch-soft border border-[var(--gold-line)] bg-[var(--cream)]"
          onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onTouchStart={() => setHover((h) => !h)}>
          <div className="relative aspect-[3/4]">
            {a ? <img src={img(a)} alt={pick(p, "name")} loading="lazy" className="absolute inset-0 h-full w-full object-cover img-swap" style={{ opacity: hover && b ? 0 : 1 }} /> :
              <div className="jaali absolute inset-0 !opacity-20" />}
            {b && <img src={img(b)} alt="" loading="lazy" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover img-swap" style={{ opacity: hover ? 1 : 0 }} />}
            {!p.in_stock && <span className="absolute bottom-3 left-3 rounded-full bg-[var(--bg)]/95 px-3 py-1 text-xs font-semibold">{t("outOfStock")}</span>}
          </div>
        </Link>
        <div className="absolute left-3 top-6"><Badge badge={p.badge} /></div>
        <button onClick={() => toggleWish({ id: p.id, slug: p.slug, name: p.name, name_hi: p.name_hi, price: p.price, image: a })}
          className="icon-btn absolute right-2 top-2 bg-[var(--bg)]/90" aria-label={t("saveWish")} aria-pressed={saved} data-testid={`wishlist-toggle-${p.slug}`}>
          <Heart size={20} strokeWidth={1.75} className={saved ? "fill-[var(--gold-rich)] text-[var(--gold-rich)]" : ""} />
        </button>
      </div>
      <div className="px-1 pt-3">
        <Link to={`/product/${p.slug}`} className="block text-[15px] font-medium leading-snug transition-colors duration-500 hover:text-[var(--gold-deep)]">{pick(p, "name")}</Link>
        <div className="mt-1 flex items-center gap-2">
          <span className="font-semibold text-[var(--wine)]" data-testid={`product-price-${p.slug}`}>{inr(p.price)}</span>
          {p.mrp > p.price && <span className="text-sm text-[var(--muted)] line-through">{inr(p.mrp)}</span>}
        </div>
        {p.colors?.length > 1 && (
          <div className="mt-1 flex flex-wrap gap-0.5" role="group" aria-label={t("colour")}>
            {p.colors.map((c, i) => (
              <button key={c.name} onClick={() => setCi(i)} aria-label={`${t("colour")}: ${pick(c, "name")}`} aria-pressed={ci === i}
                className="flex h-11 w-9 items-center justify-center" data-testid={`card-swatch-${p.slug}-${i}`}>
                <span className={`h-5 w-5 rounded-full border transition-shadow duration-500 ${ci === i ? "border-[var(--gold-deep)] ring-2 ring-[var(--gold-line)]" : "border-[var(--gold-line)]"}`} style={{ background: c.hex }} />
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export function ProductGrid({ items, testid = "product-grid" }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6" data-testid={testid}>
      {items.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
    </div>
  );
}
