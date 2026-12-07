import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams, Navigate } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { api } from "@/lib/api";
import { useLang, OCCS, Hi } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { ProductGrid } from "@/components/shop/ProductCard";
import { Filters } from "@/components/shop/Filters";
import { EmptyCatalogue } from "@/pages/Home";
import { Divider } from "@/components/brand/BrandIcons";

const KEYS = ["size", "color", "fabric", "occasion", "min_price", "max_price", "sort", "q", "badge"];

export default function Listing({ mode }) {
  const { slug } = useParams();
  const { t } = useLang();
  const [sp, setSp] = useSearchParams();
  const [data, setData] = useState({ items: [], total: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState(false);
  const value = useMemo(() => Object.fromEntries(KEYS.map((k) => [k, sp.get(k) || ""]).filter(([, v]) => v)), [sp]);

  const { categories } = useStore();
  const [missing, setMissing] = useState(false);
  const invalid = missing || (mode === "occasion" && !OCCS.includes(slug));
  const title = mode === "category" ? (categories.find((c) => c.slug === slug)?.name || "") : mode === "occasion" ? t(`occ_${slug}`) : mode === "new" ? t("newArrivals") : value.q ? `“${value.q}”` : t("shopAll");

  useEffect(() => {
    if (invalid) return;
    const params = { ...value, page, limit: 12, sort: value.sort || "new" };
    if (mode === "category") params.category = slug;
    if (mode === "occasion") params.occasion = slug;
    if (mode === "new") params.new = true;
    setLoading(true);
    api.get("/products", { params }).then((r) => setData((d) => ({ ...r.data, items: page > 1 ? [...d.items, ...r.data.items] : r.data.items })))
      .catch((e) => { if (e?.response?.status === 404) setMissing(true); setData({ items: [], total: 0, pages: 1 }); }).finally(() => setLoading(false));
  }, [value, page, mode, slug, invalid]);
  useEffect(() => { setPage(1); setMissing(false); }, [value, mode, slug]);

  if (invalid) return <Navigate to="/404" replace />;
  const apply = (v) => { setSp(Object.fromEntries(Object.entries(v).filter(([, x]) => x))); setSheet(false); };
  const filters = <Filters value={value} onChange={apply} hideOccasion={mode === "occasion"} />;

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 lg:px-8" data-testid="listing-page">
      <div className="mb-8 fade-in">
        <p className="mb-1"><Hi k={mode === "occasion" ? slug : mode === "new" ? "newArrivals" : "shop"} /></p>
        <h1 className="h-display text-4xl text-[var(--wine)] sm:text-5xl" data-testid="listing-title">{title}</h1>
        <Divider className="mt-6 max-w-xs" />
      </div>
      <div className="mb-6 flex items-center justify-between gap-3">
        <p className="text-sm text-[var(--muted)]" data-testid="listing-count">{data.total} {t("results")}</p>
        <div className="flex items-center gap-2">
          <button className="btn-outline !min-h-[44px] !px-4 lg:hidden" onClick={() => setSheet(true)} data-testid="mobile-filters-btn"><SlidersHorizontal size={18} /> {t("filters")}</button>
          <label htmlFor="sort" className="sr-only">{t("sort")}</label>
          <select id="sort" className="field !w-auto !min-h-[44px]" value={value.sort || "new"} onChange={(e) => apply({ ...value, sort: e.target.value })} data-testid="sort-select">
            {["new", "price_asc", "price_desc", "best"].map((s) => <option key={s} value={s}>{t(`sort_${s}`)}</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-10 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block" aria-label={t("filters")}>{filters}</aside>
        <div>
          {!loading && data.items.length === 0 ? <EmptyCatalogue /> : <ProductGrid items={data.items} />}
          {page < data.pages && (
            <div className="mt-10 text-center"><button className="btn-outline" disabled={loading} onClick={() => setPage((p) => p + 1)} data-testid="load-more-btn">{t("loadMore")}</button></div>
          )}
        </div>
      </div>
      <Drawer open={sheet} onOpenChange={setSheet}>
        <DrawerContent className="max-h-[85vh] bg-[var(--bg)]" data-testid="mobile-filters-sheet">
          <DrawerTitle className="h-display px-5 pt-3 text-2xl text-[var(--wine)]">{t("filters")}</DrawerTitle>
          <div className="overflow-y-auto px-5 py-4">{filters}</div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
