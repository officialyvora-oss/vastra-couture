import { useEffect, useState } from "react";
import { Star, BadgeCheck } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { Hi } from "@/lib/i18n";
import { Divider } from "@/components/brand/BrandIcons";

export const Stars = ({ value, size = 18 }) => (
  <span className="inline-flex gap-0.5 text-[var(--gold-rich)]" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} strokeWidth={1.6} className={i <= Math.round(value) ? "fill-[var(--gold-rich)]" : ""} aria-hidden="true" />)}
  </span>
);

function ReviewForm({ slug, onDone }) {
  const [f, setF] = useState({ name: "", email: "", rating: 0, title: "", text: "", website: "" });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (f.name.trim().length < 2) er.name = "Please enter your name";
    if (!/^\S+@\S+\.\S+$/.test(f.email)) er.email = "Please enter a valid email";
    if (!f.rating) er.rating = "Please choose a star rating";
    if (f.text.trim().length < 10) er.text = "Thoda aur likhiye — at least 10 characters";
    setErrs(er); if (Object.keys(er).length) return;
    setBusy(true);
    try { const r = await api.post(`/products/${slug}/reviews`, f); toast.success(r.data.message); onDone(); }
    catch (x) { toast.error(errMsg(x)); } finally { setBusy(false); }
  };
  const err = (k) => errs[k] && <p className="mt-1 text-sm text-[var(--warn)]" role="alert">{errs[k]}</p>;
  return (
    <form onSubmit={submit} noValidate className="card-soft space-y-4 p-5" data-testid="review-form">
      <fieldset>
        <legend className="label">Your rating</legend>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" role="radio" aria-checked={f.rating === i} aria-label={`${i} star${i > 1 ? "s" : ""}`} onClick={() => setF({ ...f, rating: i })}
              className="icon-btn" data-testid={`review-star-${i}`}><Star size={24} strokeWidth={1.6} className={i <= f.rating ? "fill-[var(--gold-rich)] text-[var(--gold-rich)]" : ""} /></button>
          ))}
        </div>{err("rating")}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="rv-name">Name</label><input id="rv-name" className="field" autoComplete="name" maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="review-name-input" />{err("name")}</div>
        <div><label className="label" htmlFor="rv-email">Email (not shown publicly)</label><input id="rv-email" type="email" autoComplete="email" className="field" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} data-testid="review-email-input" />{err("email")}</div>
      </div>
      <div><label className="label" htmlFor="rv-title">Title (optional)</label><input id="rv-title" className="field" maxLength={100} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} data-testid="review-title-input" /></div>
      <div><label className="label" htmlFor="rv-text">Your review</label><textarea id="rv-text" rows={4} maxLength={1500} className="field" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} data-testid="review-text-input" />{err("text")}</div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
      <button className="btn-gold" disabled={busy} data-testid="review-submit-btn">{busy ? "Sending…" : "Submit review"}</button>
      <p className="text-xs text-[var(--muted)]">Reviews are checked by our team before they appear.</p>
    </form>
  );
}

export function Reviews({ slug, rating }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  useEffect(() => { api.get(`/products/${slug}/reviews`).then((r) => setItems(r.data.items)).catch(() => setItems([])); }, [slug]);
  return (
    <section className="mt-20" data-testid="reviews-section">
      <Divider className="mb-10" />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Hi k="reviews" />
          <h2 className="h-display text-3xl text-[var(--wine)]">Customer reviews</h2>
          {rating.count > 0 ? <p className="mt-1 flex items-center gap-2 text-sm" data-testid="review-summary"><Stars value={rating.avg} /> {rating.avg} · {rating.count} review{rating.count > 1 ? "s" : ""}</p>
            : <p className="mt-1 text-sm text-[var(--muted)]" data-testid="review-summary">No reviews yet — be the first to share your experience.</p>}
        </div>
        <button className="btn-outline" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="write-review-btn">{open ? "Close" : "Write a review"}</button>
      </div>
      {open && <div className="mb-8 fade-in"><ReviewForm slug={slug} onDone={() => setOpen(false)} /></div>}
      <ul className="grid gap-4 md:grid-cols-2" data-testid="review-list">
        {items.map((r) => (
          <li key={r.id} className="card-soft space-y-2 p-5">
            <div className="flex items-center justify-between gap-2"><Stars value={r.rating} size={16} /><span className="text-xs text-[var(--muted)]">{new Date(r.at).toLocaleDateString("en-IN", { dateStyle: "medium" })}</span></div>
            {r.title && <p className="font-semibold">{r.title}</p>}
            <p className="whitespace-pre-line text-[15px]">{r.text}</p>
            <p className="flex items-center gap-1 text-sm text-[var(--muted)]">— {r.name}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export { BadgeCheck };
