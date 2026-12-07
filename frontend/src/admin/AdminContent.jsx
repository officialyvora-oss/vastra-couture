import { useEffect, useState } from "react";
import { Plus, Trash2, Check, EyeOff } from "lucide-react";
import { api, img } from "@/lib/api";
import { A, useFetch, run, PageHead, fmtDate } from "@/admin/ui";
import { ImageStrip } from "@/admin/AdminProducts";

export function Categories() {
  const [list, reload] = useFetch("/admin/categories");
  const [name, setName] = useState("");
  const [edit, setEdit] = useState({});
  const add = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) return;
    if (await run(() => api.post("/admin/categories", { name, sort: (list?.length || 0), active: true }), "Category added")) { setName(""); reload(); }
  };
  const save = async (c, patch) => { if (await run(() => api.put(`/admin/categories/${c.slug}`, { name: c.name, sort: c.sort, active: c.active, ...patch }), "Saved")) reload(); };
  return (
    <div data-testid="admin-categories">
      <PageHead title="Categories" />
      <form onSubmit={add} className={`${A.card} mb-6 flex flex-wrap items-end gap-3`}>
        <div className="flex-1"><label className="label" htmlFor="cat-name">New category name</label><input id="cat-name" className="field" maxLength={40} placeholder="e.g. Sarees, Lehengas, Co-ords" value={name} onChange={(e) => setName(e.target.value)} data-testid="category-name-input" /></div>
        <button className="btn-gold" data-testid="category-add-btn"><Plus size={18} /> Add</button>
      </form>
      <div className={`${A.card} overflow-x-auto !p-0`}>
        <table className="w-full min-w-[560px]"><thead className="bg-[var(--cream)]"><tr>{["Name", "Order", "Products", "Shown in menu", ""].map((h) => <th key={h} className={A.th}>{h}</th>)}</tr></thead>
          <tbody>{list?.map((c) => (
            <tr key={c.slug} className="border-t border-[var(--gold-line)]" data-testid={`category-row-${c.slug}`}>
              <td className={A.td}><input className="field !min-h-[40px]" aria-label="Category name" value={edit[c.slug]?.name ?? c.name} onChange={(e) => setEdit({ ...edit, [c.slug]: { ...edit[c.slug], name: e.target.value } })} onBlur={() => edit[c.slug]?.name && edit[c.slug].name !== c.name && save(c, { name: edit[c.slug].name })} /></td>
              <td className={A.td}><input className="field !min-h-[40px] !w-20" inputMode="numeric" aria-label="Menu order" value={edit[c.slug]?.sort ?? c.sort} onChange={(e) => setEdit({ ...edit, [c.slug]: { ...edit[c.slug], sort: e.target.value.replace(/\D/g, "") } })} onBlur={() => edit[c.slug]?.sort !== undefined && save(c, { sort: +edit[c.slug].sort || 0 })} /></td>
              <td className={A.td}>{c.products}</td>
              <td className={A.td}><button className="btn-outline !min-h-[36px] !px-3 text-xs" onClick={() => save(c, { active: !c.active })} data-testid={`category-toggle-${c.slug}`}>{c.active ? "Shown" : "Hidden"}</button></td>
              <td className={A.td}><button className="icon-btn text-[var(--warn)]" aria-label={`Delete ${c.name}`} onClick={async () => { if (window.confirm(`Delete category ${c.name}?`) && await run(() => api.delete(`/admin/categories/${c.slug}`), "Deleted")) reload(); }} data-testid={`category-delete-${c.slug}`}><Trash2 size={18} /></button></td>
            </tr>))}</tbody></table>
      </div>
      <p className="mt-3 text-xs text-[var(--muted)]">Lower order numbers appear first in the menu. A category with products cannot be deleted — hide it instead.</p>
    </div>
  );
}

export function Reviews() {
  const [status, setStatus] = useState("pending");
  const [d, reload] = useFetch("/admin/reviews", { status });
  const act = async (id, s) => { if (await run(() => api.patch(`/admin/reviews/${id}`, { status: s }), s === "approved" ? "Review published" : "Updated")) reload(); };
  return (
    <div data-testid="admin-reviews">
      <PageHead title="Reviews">
        {[["pending", `Pending${d?.pending ? ` (${d.pending})` : ""}`], ["approved", "Published"], ["hidden", "Hidden"]].map(([k, l]) => <button key={k} className={`${status === k ? "btn-gold" : "btn-outline"} !min-h-[40px]`} onClick={() => setStatus(k)} data-testid={`reviews-tab-${k}`}>{l}</button>)}
      </PageHead>
      {d && !d.items.length && <p className="text-sm text-[var(--muted)]">Nothing here.</p>}
      <ul className="space-y-3">{d?.items.map((r) => (
        <li key={r.id} className={A.card} data-testid={`review-row-${r.id}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)} · {r.product_name}</p>
            <span className="text-xs text-[var(--muted)]">{fmtDate(r.at)}</span>
          </div>
          {r.title && <p className="mt-2 font-medium">{r.title}</p>}
          <p className="mt-1 whitespace-pre-line text-sm">{r.text}</p>
          <p className="mt-2 text-xs text-[var(--muted)]">{r.name} · {r.email} {r.verified && "· Verified buyer"}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {r.status !== "approved" && <button className="btn-gold !min-h-[40px]" onClick={() => act(r.id, "approved")} data-testid={`review-approve-${r.id}`}><Check size={16} /> Publish</button>}
            {r.status !== "hidden" && <button className="btn-outline !min-h-[40px]" onClick={() => act(r.id, "hidden")} data-testid={`review-hide-${r.id}`}><EyeOff size={16} /> Hide</button>}
            <button className="btn-outline !min-h-[40px] !border-[var(--warn)] text-[var(--warn)]" onClick={() => window.confirm("Delete this review?") && act(r.id, "deleted")} data-testid={`review-delete-${r.id}`}><Trash2 size={16} /> Delete</button>
          </div>
        </li>))}</ul>
    </div>
  );
}

function SizeGuideEditor({ g, set }) {
  const cols = g.columns.length ? g.columns : [];
  const setCell = (ri, ci, v) => set({ ...g, rows: g.rows.map((r, i) => (i === ri ? cols.map((_, j) => (j === ci ? v : r[j] || "")) : r)) });
  return (
    <div className="space-y-4" data-testid="size-guide-editor">
      <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5 accent-[var(--gold-rich)]" checked={g.enabled} onChange={(e) => set({ ...g, enabled: e.target.checked })} data-testid="size-guide-enabled" /> Show size guide on the website</label>
      <p className="text-xs text-[var(--muted)]">Off = no size guide anywhere on the site. When on, it appears as a popup on product pages (you can switch it off per product) and on /size-guide.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-outline !min-h-[40px]" disabled={cols.length >= 10} onClick={() => set({ ...g, columns: [...cols, cols.length ? "" : "Size"], rows: g.rows.map((r) => [...r, ""]) })} data-testid="sg-add-col"><Plus size={16} /> Column</button>
        <button type="button" className="btn-outline !min-h-[40px]" disabled={!cols.length || g.rows.length >= 30} onClick={() => set({ ...g, rows: [...g.rows, cols.map(() => "")] })} data-testid="sg-add-row"><Plus size={16} /> Row</button>
      </div>
      {cols.length > 0 && (
        <div className="overflow-x-auto"><table><thead><tr>{cols.map((c, ci) => (
          <th key={ci} className="p-1"><div className="flex items-center gap-1">
            <input className="field !min-h-[40px] !w-28 font-semibold" aria-label={`Column ${ci + 1} heading`} maxLength={30} value={c} placeholder="Heading" onChange={(e) => set({ ...g, columns: cols.map((x, j) => (j === ci ? e.target.value : x)) })} />
            <button type="button" className="icon-btn !min-h-[32px] !min-w-[32px]" aria-label="Remove column" onClick={() => set({ ...g, columns: cols.filter((_, j) => j !== ci), rows: g.rows.map((r) => r.filter((_, j) => j !== ci)) })}><Trash2 size={14} /></button></div></th>))}<th /></tr></thead>
          <tbody>{g.rows.map((r, ri) => (
            <tr key={ri}>{cols.map((_, ci) => <td key={ci} className="p-1"><input className="field !min-h-[40px] !w-28" aria-label={`Row ${ri + 1} ${cols[ci]}`} maxLength={30} value={r[ci] || ""} onChange={(e) => setCell(ri, ci, e.target.value)} /></td>)}
              <td className="p-1"><button type="button" className="icon-btn" aria-label="Remove row" onClick={() => set({ ...g, rows: g.rows.filter((_, i) => i !== ri) })}><Trash2 size={16} /></button></td></tr>))}</tbody></table></div>
      )}
      <div><label className="label" htmlFor="sg-note">Note under the table (optional)</label><textarea id="sg-note" rows={3} maxLength={1000} className="field" value={g.note} onChange={(e) => set({ ...g, note: e.target.value })} placeholder="e.g. All measurements in inches. Between sizes? Size up or WhatsApp us." data-testid="sg-note" /></div>
    </div>
  );
}

export function StoreSettings() {
  const [s] = useFetch("/admin/settings");
  const [f, setF] = useState(null);
  useEffect(() => { if (s) setF(s); }, [s]);
  if (!f) return null;
  const fld = (k, label, help, numeric) => (
    <div><label className="label" htmlFor={`st-${k}`}>{label}</label>
      <input id={`st-${k}`} className="field" inputMode={numeric ? "numeric" : undefined} value={f[k]} onChange={(e) => setF({ ...f, [k]: numeric ? e.target.value.replace(/\D/g, "") : e.target.value })} data-testid={`settings-${k}`} />
      {help && <p className="mt-1 text-xs text-[var(--muted)]">{help}</p>}</div>
  );
  const save = (e) => {
    e.preventDefault();
    const sg = { ...f.size_guide, columns: f.size_guide.columns.map((c) => c.trim()), rows: f.size_guide.rows.filter((r) => r.some((x) => (x || "").trim())) };
    run(() => api.put("/admin/settings", { ...f, size_guide: sg, free_shipping_above: +f.free_shipping_above, low_stock_threshold: +f.low_stock_threshold, dispatch_days: +f.dispatch_days }), "Settings saved");
  };
  return (
    <form onSubmit={save} className="space-y-6" data-testid="admin-settings"><PageHead title="Store settings"><button className="btn-gold" data-testid="settings-save-btn">Save</button></PageHead>
      <section className={`${A.card} grid gap-5 md:grid-cols-2`}>
        <h2 className="font-semibold md:col-span-2">Contact & boutique</h2>
        {fld("whatsapp_number", "WhatsApp number", "Format: 91 + 10 digits, e.g. 919876543210.", true)}
        {fld("contact_email", "Contact email shown on site")}
        <div className="md:col-span-2">{fld("store_address", "Boutique address (shown with map)")}</div>
        {fld("store_hours", "Boutique timings (optional)", "e.g. Mon–Sat, 11 am – 8 pm")}
      </section>
      <section className={`${A.card} space-y-3`}>
        <h2 className="font-semibold">Home page banner photo (optional)</h2>
        <p className="text-xs text-[var(--muted)]">Without a photo, the home page shows the gold logo with the tagline. Use a wide (landscape) photo.</p>
        <ImageStrip images={f.hero_image ? [f.hero_image] : []} onChange={(ids) => setF({ ...f, hero_image: ids[ids.length - 1] || "" })} testid="hero-image" />
        {f.hero_image && <img src={img(f.hero_image)} alt="" className="hidden" />}
      </section>
      <section className={`${A.card} grid gap-5 md:grid-cols-2`}>
        <h2 className="font-semibold md:col-span-2">Shipping & stock</h2>
        {fld("pickup_pincode", "Pickup pincode (where parcels ship from)", "Required for shipping rates at checkout.", true)}
        {fld("pickup_location", "Shiprocket pickup location name", "Must exactly match the pickup location nickname in Shiprocket.")}
        {fld("free_shipping_above", "Free shipping above ₹ (0 = always charge shipping)", "", true)}
        {fld("low_stock_threshold", "Low stock alert when stock ≤", "", true)}
        {fld("dispatch_days", "Dispatch days added to delivery estimate", "", true)}
      </section>
      <section className={A.card}><h2 className="mb-3 font-semibold">Size guide</h2><SizeGuideEditor g={f.size_guide} set={(size_guide) => setF({ ...f, size_guide })} /></section>
      <div className="flex justify-end"><button className="btn-gold" data-testid="settings-save-btn-bottom">Save settings</button></div>
    </form>
  );
}
