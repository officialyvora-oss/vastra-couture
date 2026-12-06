import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Truck, RefreshCw, Package } from "lucide-react";
import { api, inr, img } from "@/lib/api";
import { A, useFetch, run, PageHead, Pager, StatusPill, fmtDate } from "@/admin/ui";

const FILTERS = ["", "confirmed", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"];

export function OrdersList({ base }) {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [d] = useFetch("/admin/orders", { status, q, page });
  return (
    <div data-testid="admin-orders">
      <PageHead title="Orders"><input className="field !w-64" placeholder="Search ID, name, email, phone" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} data-testid="order-search" /></PageHead>
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
        {FILTERS.map((s) => <button key={s} className={`${status === s ? "btn-gold" : "btn-outline"} !min-h-[40px] shrink-0 capitalize`} onClick={() => { setStatus(s); setPage(1); }} data-testid={`order-filter-${s || "all"}`}>{s ? s.replaceAll("_", " ") : "All"}</button>)}
      </div>
      <div className={`${A.card} overflow-x-auto !p-0`}>
        <table className="w-full min-w-[720px]"><thead className="bg-[var(--cream)]"><tr>{["Order", "Customer", "Items", "Total", "Payment", "Status", "Date"].map((h) => <th key={h} className={A.th}>{h}</th>)}</tr></thead>
          <tbody>{d?.items.map((o) => (
            <tr key={o.id} className="border-t border-[var(--gold-line)] hover:bg-[var(--cream)]" data-testid={`order-row-${o.id}`}>
              <td className={A.td}><Link to={`${base}/orders/${o.id}`} className="font-semibold underline-offset-4 hover:underline">#{o.id.split("-")[0].toUpperCase()}</Link></td>
              <td className={A.td}>{o.customer.name}<span className="block text-xs text-[var(--muted)]">{o.address.city}</span></td>
              <td className={A.td}>{o.items.reduce((s, i) => s + i.qty, 0)}</td>
              <td className={A.td}>{inr(o.total)}</td>
              <td className={A.td}><span className="text-xs capitalize">{o.payment_status.replaceAll("_", " ")}</span></td>
              <td className={A.td}><StatusPill s={o.status} /></td>
              <td className={A.td}>{fmtDate(o.created_at)}</td>
            </tr>))}</tbody></table>
        {d && !d.items.length && <p className="p-5 text-sm text-[var(--muted)]">No orders here yet.</p>}
      </div>
      {d && <Pager page={page} pages={d.pages} set={setPage} />}
    </div>
  );
}

export function OrderDetail({ base }) {
  const { id } = useParams();
  const [o, reload] = useFetch(`/admin/orders/${id}`);
  const [busy, setBusy] = useState("");
  const [refund, setRefund] = useState({ amount: "", reason: "" });
  if (!o) return null;
  const act = async (key, fn, ok) => { setBusy(key); const r = await run(fn, ok); setBusy(""); if (r?.data?.warning) alert(r.data.warning); reload(); };
  const status = (s, label) => act(s, () => api.post(`/admin/orders/${id}/status`, { status: s }), label);
  const sh = o.shipment || {};
  const remaining = o.total - (o.refunded_amount || 0);
  return (
    <div className="space-y-6" data-testid="admin-order-detail">
      <Link to={`${base}/orders`} className="flex min-h-[44px] items-center gap-2 text-sm"><ArrowLeft size={18} /> All orders</Link>
      <PageHead title={`Order #${o.id.split("-")[0].toUpperCase()}`}><StatusPill s={o.status} /></PageHead>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <div className={A.card}>
            <h2 className="mb-3 font-semibold">Items</h2>
            <ul className="space-y-3">{o.items.map((i) => (
              <li key={i.variant_id} className="flex gap-3 text-sm">
                <div className="h-16 w-12 shrink-0 overflow-hidden rounded bg-[var(--cream)]">{i.image && <img src={img(i.image)} alt="" className="h-full w-full object-cover" />}</div>
                <div className="flex-1"><p className="font-medium">{i.name}</p><p className="text-[var(--muted)]">{i.color} · {i.size} · ×{i.qty}</p></div><span>{inr(i.line_total)}</span>
              </li>))}</ul>
            <dl className="mt-4 space-y-1 border-t border-[var(--gold-line)] pt-3 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{inr(o.subtotal)}</dd></div>
              {o.discount > 0 && <div className="flex justify-between"><dt>Discount ({o.coupon})</dt><dd>−{inr(o.discount)}</dd></div>}
              <div className="flex justify-between"><dt>Shipping</dt><dd>{inr(o.shipping)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Total paid</dt><dd>{inr(o.total)}</dd></div>
              {o.refunded_amount > 0 && <div className="flex justify-between text-[var(--warn)]"><dt>Refunded</dt><dd>−{inr(o.refunded_amount)}</dd></div>}
            </dl>
          </div>
          <div className={A.card} data-testid="shipment-card">
            <h2 className="mb-3 flex items-center gap-2 font-semibold"><Truck size={20} /> Shipment (Shiprocket)</h2>
            {sh.error && !sh.awb && <p className="mb-3 rounded-lg border border-[var(--warn)]/40 bg-[#FBEFE7] p-3 text-sm text-[var(--warn)]" role="alert" data-testid="shipment-error">{sh.error}</p>}
            {sh.shipment_id ? (
              <div className="space-y-1 text-sm">
                <p>Shiprocket order: {sh.sr_order_id} · Shipment: {sh.shipment_id}</p>
                <p>AWB: <b className="font-semibold">{sh.awb || "not assigned yet"}</b> {sh.courier && `· ${sh.courier}`}</p>
                <p>Courier status: {sh.status || "—"} {sh.last_synced && <span className="text-[var(--muted)]">(updated {fmtDate(sh.last_synced)})</span>}</p>
                {sh.tracking?.length > 0 && <ul className="mt-2 space-y-1 border-l border-[var(--gold-line)] pl-3">{sh.tracking.map((a, k) => <li key={k}>{a.status} — {a.location} <span className="text-[var(--muted)]">{a.date}</span></li>)}</ul>}
              </div>
            ) : <p className="text-sm text-[var(--muted)]">Not pushed to Shiprocket yet.</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {(!sh.shipment_id || !sh.awb) && o.status !== "cancelled" && <button className="btn-outline !min-h-[40px]" disabled={!!busy} onClick={() => act("push", () => api.post(`/admin/orders/${id}/push-shipment`), "Sent to Shiprocket")} data-testid="push-shipment-btn"><Package size={16} /> {sh.shipment_id ? "Assign AWB" : "Push to Shiprocket"}</button>}
              {sh.awb && <button className="btn-outline !min-h-[40px]" disabled={!!busy} onClick={() => act("track", () => api.post(`/admin/orders/${id}/refresh-tracking`), "Tracking updated")} data-testid="refresh-tracking-btn"><RefreshCw size={16} /> Refresh tracking</button>}
            </div>
          </div>
          <div className={A.card}><h2 className="mb-3 font-semibold">Timeline</h2>
            <ul className="space-y-1 text-sm">{o.status_history.map((h, k) => <li key={k}><StatusPill s={h.status} /> <span className="ml-2">{h.note}</span> <span className="float-right text-[var(--muted)]">{fmtDate(h.at)}</span></li>)}</ul>
            {o.refunds?.length > 0 && <ul className="mt-3 space-y-1 border-t border-[var(--gold-line)] pt-3 text-sm">{o.refunds.map((r, k) => <li key={k}>Refund {inr(r.amount)} by {r.by} — {r.reason || "no reason"} <span className="float-right text-[var(--muted)]">{fmtDate(r.at)}</span></li>)}</ul>}
          </div>
        </div>
        <div className="space-y-6">
          <div className={A.card}>
            <h2 className="mb-2 font-semibold">Customer</h2>
            <p className="text-sm">{o.customer.name}<br />{o.customer.email}<br />{o.customer.phone}</p>
            <h2 className="mb-2 mt-4 font-semibold">Ship to</h2>
            <p className="whitespace-pre-line text-sm">{[o.address.line1, o.address.line2, o.address.landmark, `${o.address.city}, ${o.address.state} ${o.address.pincode}`].filter(Boolean).join("\n")}</p>
            <p className="mt-3 text-xs text-[var(--muted)]">Paid via {o.payment_method || "Razorpay"} · {o.razorpay_payment_id}<br />Est. delivery {o.estimated_delivery}</p>
          </div>
          <div className={`${A.card} space-y-2`} data-testid="status-actions">
            <h2 className="font-semibold">Update status</h2>
            <p className="text-xs text-[var(--muted)]">Customer gets an email at every step. Courier updates also change this automatically.</p>
            {o.status === "confirmed" && <button className="btn-gold w-full" disabled={!!busy} onClick={() => status("packed", "Marked packed")} data-testid="mark-packed-btn">Mark packed {sh.shipment_id ? "" : "& push to Shiprocket"}</button>}
            {["packed"].includes(o.status) && <button className="btn-outline w-full" disabled={!!busy} onClick={() => status("shipped", "Marked shipped")} data-testid="mark-shipped-btn">Mark shipped</button>}
            {o.status === "shipped" && <button className="btn-outline w-full" disabled={!!busy} onClick={() => status("out_for_delivery", "Updated")} data-testid="mark-ofd-btn">Mark out for delivery</button>}
            {["shipped", "out_for_delivery"].includes(o.status) && <button className="btn-outline w-full" disabled={!!busy} onClick={() => status("delivered", "Marked delivered")} data-testid="mark-delivered-btn">Mark delivered</button>}
            {["confirmed", "packed"].includes(o.status) && <button className="btn-outline w-full !border-[var(--warn)] text-[var(--warn)]" disabled={!!busy}
              onClick={() => window.confirm("Cancel this order? Stock goes back to inventory. Refund separately below.") && status("cancelled", "Order cancelled")} data-testid="cancel-order-btn">Cancel order</button>}
          </div>
          <form className={`${A.card} space-y-3`} data-testid="refund-form" onSubmit={(e) => {
            e.preventDefault();
            const amt = parseInt(refund.amount, 10);
            if (!(amt > 0) || amt > remaining) return alert(`Enter an amount between ₹1 and ₹${remaining}`);
            if (!window.confirm(`Refund ₹${amt} to the customer via Razorpay?`)) return;
            act("refund", () => api.post(`/admin/orders/${id}/refund`, { amount: amt, reason: refund.reason }), "Refund initiated").then(() => setRefund({ amount: "", reason: "" }));
          }}>
            <h2 className="font-semibold">Refund via Razorpay</h2>
            <p className="text-xs text-[var(--muted)]">Refundable: {inr(remaining)}</p>
            <label className="label" htmlFor="rf-amt">Amount ₹</label>
            <input id="rf-amt" inputMode="numeric" className="field" value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value.replace(/\D/g, "") })} disabled={remaining <= 0} data-testid="refund-amount-input" />
            <label className="label" htmlFor="rf-reason">Reason</label>
            <input id="rf-reason" className="field" maxLength={200} value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} data-testid="refund-reason-input" />
            <button className="btn-outline w-full" disabled={!!busy || remaining <= 0} data-testid="refund-submit-btn">Issue refund</button>
          </form>
        </div>
      </div>
    </div>
  );
}
