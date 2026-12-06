import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useLang, OCCS } from "@/lib/i18n";

function Group({ title, children }) {
  return <fieldset className="border-b border-[var(--gold-line)] pb-5"><legend className="eyebrow mb-3">{title}</legend>{children}</fieldset>;
}

const Chip = ({ on, onClick, children, testid }) => (
  <button type="button" onClick={onClick} aria-pressed={on} data-testid={testid}
    className={`min-h-[44px] rounded-full border px-4 text-sm transition-colors duration-500 ${on ? "border-[var(--gold-deep)] bg-[var(--beige)] font-semibold" : "border-[var(--gold-line)] bg-white hover:bg-[var(--cream)]"}`}>{children}</button>
);

export function Filters({ value, onChange, hideOccasion }) {
  const { t } = useLang();
  const [facets, setFacets] = useState({ colors: [], fabrics: [], sizes: [], price: { min: 0, max: 0 } });
  const [minP, setMinP] = useState(value.min_price || "");
  const [maxP, setMaxP] = useState(value.max_price || "");
  useEffect(() => { api.get("/products/facets").then((r) => setFacets(r.data)).catch(() => {}); }, []);
  const list = (k) => (value[k] ? value[k].split(",") : []);
  const toggle = (k, v) => {
    const cur = list(k);
    const next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
    onChange({ ...value, [k]: next.join(",") });
  };
  return (
    <div className="space-y-5" data-testid="filters-panel">
      <Group title={t("size")}>
        <div className="flex flex-wrap gap-2">{(facets.sizes.length ? facets.sizes : ["XS", "S", "M", "L", "XL", "XXL"]).map((s) => <Chip key={s} on={list("size").includes(s)} onClick={() => toggle("size", s)} testid={`filter-size-${s}`}>{s}</Chip>)}</div>
      </Group>
      {facets.colors.length > 0 && <Group title={t("colour")}>
        <div className="flex flex-wrap gap-2">{facets.colors.map((c) => <Chip key={c} on={list("color").includes(c)} onClick={() => toggle("color", c)} testid={`filter-color-${c}`}>{c}</Chip>)}</div>
      </Group>}
      {facets.fabrics.length > 0 && <Group title={t("fabric")}>
        <div className="flex flex-wrap gap-2">{facets.fabrics.map((c) => <Chip key={c} on={list("fabric").includes(c)} onClick={() => toggle("fabric", c)} testid={`filter-fabric-${c}`}>{c}</Chip>)}</div>
      </Group>}
      {!hideOccasion && <Group title={t("occasions")}>
        <div className="flex flex-wrap gap-2">{OCCS.map((o) => <Chip key={o} on={value.occasion === o} onClick={() => onChange({ ...value, occasion: value.occasion === o ? "" : o })} testid={`filter-occasion-${o}`}>{t(`occ_${o}`)}</Chip>)}</div>
      </Group>}
      <Group title={t("price")}>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="pmin">Min price</label>
          <input id="pmin" inputMode="numeric" className="field" placeholder={`₹ ${facets.price.min || 0}`} value={minP} onChange={(e) => setMinP(e.target.value.replace(/\D/g, ""))} data-testid="filter-price-min" />
          <span aria-hidden="true">–</span>
          <label className="sr-only" htmlFor="pmax">Max price</label>
          <input id="pmax" inputMode="numeric" className="field" placeholder={`₹ ${facets.price.max || ""}`} value={maxP} onChange={(e) => setMaxP(e.target.value.replace(/\D/g, ""))} data-testid="filter-price-max" />
        </div>
        <button type="button" className="btn-outline mt-3 w-full" onClick={() => onChange({ ...value, min_price: minP, max_price: maxP })} data-testid="filter-price-apply">{t("apply")}</button>
      </Group>
      <button type="button" className="text-sm font-semibold text-[var(--gold-deep)] underline-offset-4 hover:underline min-h-[44px]"
        onClick={() => { setMinP(""); setMaxP(""); onChange({ sort: value.sort }); }} data-testid="filter-clear-all">{t("clearAll")}</button>
    </div>
  );
}
