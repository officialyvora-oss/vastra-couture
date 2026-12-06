import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CheckCircle2, Truck } from "lucide-react";
import { api, errMsg, img, inr, shortId } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { Divider, DiyaIcon } from "@/components/brand/BrandIcons";

const STEPS = ["confirmed", "packed", "shipped", "out_for_delivery", "delivered"];

export function OrderView({ o }) {
  const { t, lang } = useLang();
  const idx = STEPS.indexOf(o.status);
  return (
    <div className="space-y-6" data-testid="order-view">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p>{t("orderId")}: <b className="font-semibold" data-testid="order-short-id">#{o.short_id}</b></p>
        <p className="text-sm text-[var(--muted)]">{t("eta")}: <b className="font-semibold text-[var(--ink)]">{o.estimated_delivery}</b></p>
      </div>
      {o.status === "cancelled" ? <p className="rounded-lg bg-[var(--beige)] p-3" data-testid="order-status">{t("st_cancelled")}</p> : (
        <ol className="grid grid-cols-5 gap-1" data-testid="order-status" aria-label="Order progress">
          {STEPS.map((s, i) => (
            <li key={s} className="text-center text-xs sm:text-sm" aria-current={i === idx ? "step" : undefined}>
              <span className={`mx-auto mb-2 block h-1.5 rounded-full transition-colors duration-700 ${i <= idx ? "bg-[var(--gold-rich)]" : "bg-[var(--beige)]"}`} />
              <span className={i <= idx ? "font-semibold" : "text-[var(--muted)]"}>{t(`st_${s}`)}</span>
            </li>
          ))}
        </ol>
      )}
      {o.shipment?.awb && <p className="flex items-center gap-2 text-sm"><Truck size={18} /> {o.shipment.courier} · AWB {o.shipment.awb}</p>}
      {o.shipment?.tracking?.length > 0 && (
        <ul className="space-y-1 border-l border-[var(--gold-line)] pl-4 text-sm">{o.shipment.tracking.map((a, i) => <li key={i}><b className="font-medium">{a.status}</b> <span className="text-[var(--muted)]">— {a.location} · {a.date}</span></li>)}</ul>
      )}
      <ul className="space-y-3">
        {o.items.map((x) => (
          <li key={x.variant_id} className="flex gap-3">
            <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-[var(--cream)]">{x.image && <img src={img(x.image)} alt="" className="h-full w-full object-cover" />}</div>
            <div className="flex-1"><p className="font-medium">{lang === "hi" && x.name_hi ? x.name_hi : x.name}</p><p className="text-sm text-[var(--muted)]">{x.color} · {x.size} · ×{x.qty}</p></div>
            <span>{inr(x.line_total)}</span>
          </li>
        ))}
      </ul>
      <dl className="space-y-1 border-t border-[var(--gold-line)] pt-3">
        <div className="flex justify-between"><dt>{t("subtotal")}</dt><dd>{inr(o.subtotal)}</dd></div>
        {o.discount > 0 && <div className="flex justify-between"><dt>{t("discount")}</dt><dd>−{inr(o.discount)}</dd></div>}
        <div className="flex justify-between"><dt>{t("shipping")}</dt><dd>{inr(o.shipping)}</dd></div>
        <div className="flex justify-between text-lg font-semibold"><dt>{t("total")}</dt><dd data-testid="order-total">{inr(o.total)}</dd></div>
      </dl>
    </div>
  );
}

export function OrderConfirmation() {
  const { id } = useParams();
  const { t } = useLang();
  const [o, setO] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const email = sessionStorage.getItem("vc_last_email") || "";
    api.get("/orders/lookup", { params: { order: id, email } }).then((r) => setO(r.data)).catch((e) => setErr(errMsg(e)));
  }, [id]);
  return (
    <div className="mx-auto max-w-2xl px-5 py-14" data-testid="order-confirmation-page">
      <div className="fade-in text-center">
        <CheckCircle2 size={44} strokeWidth={1.4} className="mx-auto text-[var(--gold-rich)]" />
        <h1 className="h-display mt-4 text-4xl text-[var(--wine)]">{t("thanks")}</h1>
        <p className="mt-2 text-[var(--muted)]">{t("thanksSub")}</p>
        <Divider motif="diya" className="mx-auto my-8 max-w-xs" />
      </div>
      <div className="card-soft p-6">{o ? <OrderView o={o} /> : <p className="text-sm text-[var(--muted)]">{err || t("processing")} {err && <>{t("orderId")}: #{shortId(id)}</>}</p>}</div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/shop" className="btn-gold" data-testid="continue-shopping-btn">{t("continueShopping")}</Link>
        <Link to={`/track?order=${id}`} className="btn-outline">{t("track")}</Link>
      </div>
    </div>
  );
}

export function Track() {
  const { t } = useLang();
  const [sp] = useSearchParams();
  const [order, setOrder] = useState(sp.get("order") || "");
  const [email, setEmail] = useState(sessionStorage.getItem("vc_last_email") || "");
  const [o, setO] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const find = async (e) => {
    e.preventDefault(); setErr(""); setO(null);
    if (!order.trim() || !/^\S+@\S+\.\S+$/.test(email)) return setErr(t("badEmail"));
    setBusy(true);
    try { const r = await api.get("/orders/lookup", { params: { order: order.trim().replace("#", ""), email } }); setO(r.data); }
    catch (er) { setErr(errMsg(er)); } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-2xl px-5 py-14" data-testid="track-page">
      <p className="eyebrow mb-2">{t("track")}</p>
      <h1 className="h-display text-4xl text-[var(--wine)]">{t("trackTitle")}</h1>
      <p className="mt-2 text-[var(--muted)]">{t("trackSub")}</p>
      <form onSubmit={find} className="card-soft mt-8 grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div><label className="label" htmlFor="tr-order">{t("orderId")}</label><input id="tr-order" className="field" value={order} onChange={(e) => setOrder(e.target.value)} maxLength={40} data-testid="track-order-input" /></div>
        <div><label className="label" htmlFor="tr-email">{t("email")}</label><input id="tr-email" type="email" autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="track-email-input" /></div>
        <button className="btn-gold" disabled={busy} data-testid="track-submit-btn">{t("find")}</button>
      </form>
      {err && <p className="mt-4 text-sm text-[var(--warn)]" role="alert" data-testid="track-error">{err}</p>}
      {o && <div className="card-soft fade-in mt-6 p-6"><OrderView o={o} /></div>}
    </div>
  );
}
