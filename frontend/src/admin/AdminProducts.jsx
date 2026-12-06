import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Plus, Trash2, ArrowLeft, ArrowRight, Upload, Search, X } from "lucide-react";
import { toast } from "sonner";
import { api, img, inr, errMsg } from "@/lib/api";
import { A, useFetch, run, PageHead, Pager } from "@/admin/ui";

const CATS = [["kurtas", "Kurtas"], ["kurti-sets", "Kurti Sets"], ["sharara-gharara", "Sharara & Gharara"], ["dupattas", "Dupattas"], ["festive-wear", "Festive Wear"]];
const OCCS = [["festive", "Festive"], ["wedding", "Wedding"], ["everyday", "Everyday"]];
const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "3XL", "Free Size"];
const BADGES = [["", "No badge"], ["new", "New"], ["restocked", "Restocked"], ["festive", "Festive Edit"]];

export function ProductsList({ base }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [d] = useFetch("/admin/products", { q, page });
  return (
    <div data-testid="admin-products">
      <PageHead title="Products">
        <div className="relative"><Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" /><input className="field !w-60 !pl-9" placeholder="Search products" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} data-testid="product-search" /></div>
        <Link to={`${base}/products/new`} className="btn-gold" data-testid="add-product-btn"><Plus size={18} /> Add product</Link>
      </PageHead>
      {d && !d.items.length && <div className={`${A.card} text-center text-sm text-[var(--muted)]`}>No products yet. Click “Add product” to create your first one.</div>}
      <div className="grid gap-3">
        {d?.items.map((p) => {
          const total = p.variants.reduce((s, v) => s + v.stock, 0);
          const out = p.variants.filter((v) => v.stock === 0).length;
          const cover = p.colors[0]?.images?.[0];
          return (
            <Link key={p.id} to={`${base}/products/${p.id}`} className={`${A.card} flex items-center gap-4 !p-3 transition-colors duration-500 hover:border-[var(--gold)]`} data-testid={`admin-product-row-${p.slug}`}>
              <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-[var(--cream)]">{cover && <img src={img(cover)} alt="" className="h-full w-full object-cover" />}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.name} {!p.is_active && <span className="ml-2 rounded bg-[var(--beige)] px-2 text-xs font-normal">Hidden</span>}</p>
                <p className="text-sm text-[var(--muted)]">{CATS.find((c) => c[0] === p.category)?.[1]} · {inr(p.price)} · {p.colors.length} colour(s)</p>
              </div>
              <div className="text-right text-sm"><p>{total} in stock</p>{out > 0 && <p className="text-[var(--warn)]">{out} variant(s) sold out</p>}</div>
            </Link>
          );
        })}
      </div>
      {d && <Pager page={page} pages={d.pages} set={setPage} />}
    </div>
  );
}

const blank = () => ({ name: "", name_hi: "", description: "", description_hi: "", fabric: "", fabric_hi: "", care: "", care_hi: "", category: "", occasions: [], price: "", mrp: "", badge: "new", weight_kg: "0.5", is_active: true, matching_ids: [] });

function ImageStrip({ images, onChange, testid }) {
  const [busy, setBusy] = useState(false);
  const upload = async (files) => {
    const list = [...files];
    for (const f of list) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) { toast.error(`${f.name}: only JPG, PNG or WEBP`); return; }
      if (f.size > 8 * 1024 * 1024) { toast.error(`${f.name}: image must be under 8 MB`); return; }
    }
    if (images.length + list.length > 8) { toast.error("Max 8 photos per colour"); return; }
    setBusy(true);
    const ids = [];
    for (const f of list) {
      const fd = new FormData(); fd.append("file", f);
      try { const r = await api.post("/admin/media", fd, { timeout: 90000 }); ids.push(r.data.id); }
      catch (e) { toast.error(`${f.name}: ${errMsg(e)}`); }
    }
    onChange([...images, ...ids]); setBusy(false);
  };
  const move = (i, d) => { const n = [...images]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  return (
    <div className="flex flex-wrap gap-3" data-testid={testid}>
      {images.map((m, i) => (
        <div key={m} className="relative w-24">
          <img src={img(m)} alt="" className="h-32 w-24 rounded-lg border border-[var(--gold-line)] object-cover" />
          {i === 0 && <span className="absolute left-1 top-1 rounded bg-[var(--bg)] px-1.5 text-[10px] font-semibold">Cover</span>}
          <div className="mt-1 flex justify-between">
            <button type="button" className="icon-btn !min-h-[32px] !min-w-[32px]" onClick={() => move(i, -1)} aria-label="Move left"><ArrowLeft size={16} /></button>
            <button type="button" className="icon-btn !min-h-[32px] !min-w-[32px] text-[var(--warn)]" onClick={() => onChange(images.filter((x) => x !== m))} aria-label="Remove photo"><X size={16} /></button>
            <button type="button" className="icon-btn !min-h-[32px] !min-w-[32px]" onClick={() => move(i, 1)} aria-label="Move right"><ArrowRight size={16} /></button>
          </div>
        </div>
      ))}
      <label className={`flex h-32 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[var(--gold)] text-xs text-[var(--muted)] ${busy ? "opacity-50" : ""}`}>
        <Upload size={20} /> {busy ? "Uploading…" : "Add photos"}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={busy} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} data-testid={`${testid}-input`} />
      </label>
    </div>
  );
}

export function ProductForm({ base }) {
  const { id } = useParams();
  const nav = useNavigate();
  const [f, setF] = useState(blank());
  const [colors, setColors] = useState([{ key: 0, name: "", name_hi: "", hex: "#C59B27", images: [] }]);
  const [sizes, setSizes] = useState([]);
  const [stock, setStock] = useState({});
  const [orig, setOrig] = useState({});
  const [errs, setErrs] = useState([]);
  const [saving, setSaving] = useState(false);
  const [all] = useFetch("/admin/products", { page: 1 });
  const [slug, setSlug] = useState("");

  useEffect(() => {
    if (!id) return;
    api.get(`/admin/products/${id}`).then(({ data: p }) => {
      setSlug(p.slug);
      setF({ ...blank(), ...Object.fromEntries(Object.keys(blank()).map((k) => [k, p[k] ?? blank()[k]])), price: String(p.price), mrp: p.mrp ? String(p.mrp) : "", weight_kg: String(p.weight_kg ?? 0.5) });
      setColors(p.colors.map((c, i) => ({ ...c, key: i })));
      setSizes(p.sizes);
      const st = {}, og = {};
      p.variants.forEach((v) => { const ci = p.colors.findIndex((c) => c.name === v.color); st[`${ci}|${v.size}`] = String(v.stock); og[`${ci}|${v.size}`] = { id: v.id, stock: v.stock }; });
      setStock(st); setOrig(og);
    }).catch((e) => { toast.error(errMsg(e)); nav(`${base}/products`); });
  }, [id, base, nav]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setColor = (key, patch) => setColors((cs) => cs.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  const others = useMemo(() => (all?.items || []).filter((p) => p.id !== id), [all, id]);

  const save = async (e) => {
    e.preventDefault();
    const er = [];
    if (f.name.trim().length < 2) er.push("Product name likhiye (English).");
    if (!f.category) er.push("Category select kariye.");
    if (!(+f.price > 0)) er.push("Price daaliye.");
    if (f.mrp && +f.mrp < +f.price) er.push("MRP price se kam nahi ho sakta.");
    if (colors.some((c) => !c.name.trim())) er.push("Har colour ka naam likhiye.");
    if (new Set(colors.map((c) => c.name.trim().toLowerCase())).size !== colors.length) er.push("Do colours ka naam same nahi ho sakta.");
    if (!sizes.length) er.push("Kam se kam ek size select kariye.");
    if (colors.some((c) => !c.images.length)) er.push("Har colour ki kam se kam ek photo upload kariye.");
    setErrs(er);
    if (er.length) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    const variants = [];
    colors.forEach((c) => sizes.forEach((s) => {
      const k = `${c.key}|${s}`;
      const o = orig[k];
      variants.push({ ...(o ? { id: o.id, stock_from: o.stock } : {}), color: c.name.trim(), size: s, stock: Math.max(0, parseInt(stock[k] || "0", 10) || 0) });
    }));
    const body = {
      ...f, name: f.name.trim(), price: +f.price, mrp: f.mrp ? +f.mrp : null, weight_kg: +f.weight_kg || 0.5,
      colors: colors.map(({ name, name_hi, hex, images }) => ({ name: name.trim(), name_hi: name_hi.trim(), hex, images })), variants,
    };
    setSaving(true);
    const r = await run(() => (id ? api.put(`/admin/products/${id}`, body) : api.post("/admin/products", body)), id ? "Product updated" : "Product created");
    setSaving(false);
    if (r) nav(`${base}/products`);
  };
  const remove = async () => {
    if (!window.confirm("Delete this product? It will disappear from the shop.")) return;
    if (await run(() => api.delete(`/admin/products/${id}`), "Product deleted")) nav(`${base}/products`);
  };

  const input = (k, label, props = {}) => (
    <div><label className="label" htmlFor={`pf-${k}`}>{label}</label><input id={`pf-${k}`} className="field" value={f[k]} onChange={set(k)} data-testid={`pf-${k}`} {...props} /></div>
  );
  const area = (k, label) => (
    <div><label className="label" htmlFor={`pf-${k}`}>{label}</label><textarea id={`pf-${k}`} rows={4} maxLength={5000} className="field" value={f[k]} onChange={set(k)} data-testid={`pf-${k}`} /></div>
  );

  return (
    <form onSubmit={save} className="space-y-6" data-testid="product-form">
      <PageHead title={id ? "Edit product" : "Add product"}>
        {id && slug && <a href={`/product/${slug}`} target="_blank" rel="noopener noreferrer" className="btn-outline">View in shop</a>}
        {id && <button type="button" className="btn-outline !border-[var(--warn)] text-[var(--warn)]" onClick={remove} data-testid="pf-delete-btn"><Trash2 size={18} /> Delete</button>}
        <button className="btn-gold" disabled={saving} data-testid="pf-save-btn">{saving ? "Saving…" : "Save product"}</button>
      </PageHead>
      {errs.length > 0 && <ul className="list-disc space-y-1 rounded-xl border border-[var(--warn)]/40 bg-[#FBEFE7] p-4 pl-8 text-sm text-[var(--warn)]" role="alert" data-testid="pf-errors">{errs.map((x) => <li key={x}>{x}</li>)}</ul>}

      <section className={`${A.card} grid gap-4 md:grid-cols-2`}>
        <h2 className="font-semibold md:col-span-2">1. Basic details</h2>
        {input("name", "Name (English) *", { maxLength: 120 })}
        {input("name_hi", "Name (Hindi)", { maxLength: 200, placeholder: "e.g. गोटा पट्टी कुर्ता" })}
        <div><label className="label" htmlFor="pf-category">Category *</label>
          <select id="pf-category" className="field" value={f.category} onChange={set("category")} data-testid="pf-category"><option value="">Select…</option>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <div><span className="label">Occasions</span>
          <div className="flex flex-wrap gap-3">{OCCS.map(([v, l]) => (
            <label key={v} className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-[var(--gold-rich)]" checked={f.occasions.includes(v)} onChange={(e) => setF({ ...f, occasions: e.target.checked ? [...f.occasions, v] : f.occasions.filter((x) => x !== v) })} data-testid={`pf-occ-${v}`} />{l}</label>))}</div></div>
        {input("price", "Selling price ₹ *", { inputMode: "numeric", onChange: (e) => setF({ ...f, price: e.target.value.replace(/\D/g, "") }) })}
        {input("mrp", "MRP ₹ (optional, shown as strikethrough)", { inputMode: "numeric", onChange: (e) => setF({ ...f, mrp: e.target.value.replace(/\D/g, "") }) })}
        <div><label className="label" htmlFor="pf-badge">Badge</label>
          <select id="pf-badge" className="field" value={f.badge} onChange={set("badge")} data-testid="pf-badge">{BADGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        {input("weight_kg", "Package weight (kg) for shipping", { inputMode: "decimal", onChange: (e) => setF({ ...f, weight_kg: e.target.value.replace(/[^\d.]/g, "") }) })}
        <label className="flex min-h-[44px] items-center gap-2 text-sm md:col-span-2"><input type="checkbox" className="h-5 w-5 accent-[var(--gold-rich)]" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} data-testid="pf-active" /> Visible in shop</label>
      </section>

      <section className={`${A.card} grid gap-4 md:grid-cols-2`}>
        <h2 className="font-semibold md:col-span-2">2. Description, fabric & care</h2>
        {area("description", "Description (English)")}{area("description_hi", "Description (Hindi)")}
        {input("fabric", "Fabric (English), e.g. Chanderi silk", { maxLength: 60 })}{input("fabric_hi", "Fabric (Hindi)", { maxLength: 200 })}
        {area("care", "Care instructions (English)")}{area("care_hi", "Care instructions (Hindi)")}
      </section>

      <section className={`${A.card} space-y-5`}>
        <div className="flex items-center justify-between"><h2 className="font-semibold">3. Colours & photos</h2>
          <button type="button" className="btn-outline !min-h-[40px]" onClick={() => setColors((cs) => [...cs, { key: Math.max(...cs.map((c) => c.key)) + 1, name: "", name_hi: "", hex: "#C59B27", images: [] }])} data-testid="pf-add-colour"><Plus size={16} /> Add colour</button></div>
        <p className="text-sm text-[var(--muted)]">Each colour has its own photos. First photo = cover, second photo shows on hover.</p>
        {colors.map((c, ci) => (
          <div key={c.key} className="space-y-3 rounded-xl border border-[var(--gold-line)] bg-[var(--bg)] p-4" data-testid={`pf-colour-${ci}`}>
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
              <div><label className="label" htmlFor={`cn-${c.key}`}>Colour name *</label><input id={`cn-${c.key}`} className="field" maxLength={40} value={c.name} onChange={(e) => setColor(c.key, { name: e.target.value })} placeholder="e.g. Mustard" data-testid={`pf-colour-name-${ci}`} /></div>
              <div><label className="label" htmlFor={`ch-${c.key}`}>Colour name (Hindi)</label><input id={`ch-${c.key}`} className="field" maxLength={40} value={c.name_hi} onChange={(e) => setColor(c.key, { name_hi: e.target.value })} placeholder="e.g. सरसों पीला" /></div>
              <div><label className="label" htmlFor={`cx-${c.key}`}>Swatch</label><input id={`cx-${c.key}`} type="color" className="h-12 w-16 cursor-pointer rounded-lg border border-[var(--gold-line)]" value={c.hex} onChange={(e) => setColor(c.key, { hex: e.target.value.toUpperCase() })} data-testid={`pf-colour-hex-${ci}`} /></div>
              <button type="button" className="icon-btn text-[var(--warn)]" disabled={colors.length === 1} onClick={() => { if (window.confirm("Remove this colour and its stock?")) setColors((cs) => cs.filter((x) => x.key !== c.key)); }} aria-label="Remove colour" data-testid={`pf-colour-remove-${ci}`}><Trash2 size={18} /></button>
            </div>
            <ImageStrip images={c.images} onChange={(images) => setColor(c.key, { images })} testid={`pf-images-${ci}`} />
          </div>
        ))}
      </section>

      <section className={`${A.card} space-y-4`}>
        <h2 className="font-semibold">4. Sizes & stock</h2>
        <div className="flex flex-wrap gap-2">{SIZES.map((s) => (
          <button type="button" key={s} aria-pressed={sizes.includes(s)} onClick={() => setSizes((x) => x.includes(s) ? x.filter((y) => y !== s) : SIZES.filter((y) => [...x, s].includes(y)))}
            className={`min-h-[44px] rounded-full border px-4 text-sm ${sizes.includes(s) ? "border-[var(--gold-deep)] bg-[var(--beige)] font-semibold" : "border-[var(--gold-line)]"}`} data-testid={`pf-size-${s}`}>{s}</button>))}</div>
        {sizes.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-[420px]" data-testid="pf-stock-matrix"><thead><tr><th className={A.th}>Colour \ Size</th>{sizes.map((s) => <th key={s} className={A.th}>{s}</th>)}</tr></thead>
              <tbody>{colors.map((c) => (
                <tr key={c.key} className="border-t border-[var(--gold-line)]">
                  <td className={A.td}><span className="mr-2 inline-block h-4 w-4 rounded-full align-middle" style={{ background: c.hex }} />{c.name || "—"}</td>
                  {sizes.map((s) => (
                    <td key={s} className="px-1 py-1.5"><label className="sr-only" htmlFor={`st-${c.key}-${s}`}>Stock {c.name} {s}</label>
                      <input id={`st-${c.key}-${s}`} inputMode="numeric" className="field !min-h-[40px] !w-20 text-center" value={stock[`${c.key}|${s}`] ?? ""} placeholder="0"
                        onChange={(e) => setStock({ ...stock, [`${c.key}|${s}`]: e.target.value.replace(/\D/g, "").slice(0, 5) })} data-testid={`pf-stock-${c.name || c.key}-${s}`} /></td>))}
                </tr>))}</tbody></table>
            <p className="mt-2 text-xs text-[var(--muted)]">Stock counts are per colour + size. If orders come in while you edit, your change is applied on top of live stock (never overwrites sales).</p>
          </div>
        )}
      </section>

      <section className={`${A.card} space-y-3`}>
        <h2 className="font-semibold">5. Matching products (“Complete the look”)</h2>
        <p className="text-sm text-[var(--muted)]">Pick up to 8 — e.g. a matching dupatta.</p>
        <div className="flex flex-wrap gap-2">{others.map((p) => {
          const on = f.matching_ids.includes(p.id);
          return <button type="button" key={p.id} aria-pressed={on} disabled={!on && f.matching_ids.length >= 8} onClick={() => setF({ ...f, matching_ids: on ? f.matching_ids.filter((x) => x !== p.id) : [...f.matching_ids, p.id] })}
            className={`min-h-[40px] rounded-full border px-3 text-sm ${on ? "border-[var(--gold-deep)] bg-[var(--beige)] font-semibold" : "border-[var(--gold-line)]"}`}>{p.name}</button>;
        })}{!others.length && <span className="text-sm text-[var(--muted)]">Add more products first.</span>}</div>
      </section>
      <div className="flex justify-end"><button className="btn-gold" disabled={saving} data-testid="pf-save-btn-bottom">{saving ? "Saving…" : "Save product"}</button></div>
    </form>
  );
}
