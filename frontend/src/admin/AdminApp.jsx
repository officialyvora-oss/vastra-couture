import { useEffect, useRef, useState, useCallback } from "react";
import { Routes, Route, NavLink, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { LayoutDashboard, Package, ShoppingCart, TicketPercent, Users, ScrollText, Settings, Bell, LogOut, Mail, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { api, setCsrf, errMsg, ADMIN_PATH, LOGO_URL, inr } from "@/lib/api";
import { A, useFetch, run, PageHead, StatusPill, fmtDate, Pager } from "@/admin/ui";
import { ProductsList, ProductForm } from "@/admin/AdminProducts";
import { OrdersList, OrderDetail } from "@/admin/AdminOrders";

const base = `/${ADMIN_PATH}`;

function AuthFrame({ children, title }) {
  return (
    <div className="paper flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[var(--gold-line)] bg-[var(--bg)] p-8 shadow-[0_8px_24px_-4px_rgba(181,137,28,0.15)]">
        <img src={LOGO_URL} alt="Vastra Couture" className="mx-auto h-20 w-36 object-cover mix-blend-multiply" style={{ objectPosition: "50% 44%" }} />
        <h1 className="mt-2 text-center font-display text-2xl font-semibold text-[var(--wine)]">{title}</h1>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

function Login({ onDone }) {
  const [step, setStep] = useState("creds");
  const [f, setF] = useState({ email: "", password: "", code: "", website: "" });
  const [mfa, setMfa] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const submit = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      if (step === "creds") {
        const r = await api.post("/admin/auth/login", { email: f.email, password: f.password, website: f.website });
        setMfa(r.data.mfa_token); setStep("mfa");
      } else if (step === "mfa") {
        const r = await api.post("/admin/auth/mfa", { mfa_token: mfa, code: f.code });
        setCsrf(r.data.csrf); onDone(r.data);
      } else {
        const r = await api.post("/admin/auth/setup-request", { email: f.email, website: f.website });
        setMsg(r.data.message);
      }
    } catch (x) { setErr(errMsg(x)); if (step === "mfa" && x?.response?.status === 401 && /login again/i.test(errMsg(x))) setStep("creds"); }
    finally { setBusy(false); }
  };
  const inp = (k, label, type = "text", extra = {}) => (
    <div><label htmlFor={`a-${k}`} className="label">{label}</label>
      <input id={`a-${k}`} type={type} className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} data-testid={`admin-${k}-input`} {...extra} /></div>
  );
  return (
    <AuthFrame title={step === "reset" ? "Set / reset password" : "Admin sign in"}>
      <form onSubmit={submit} className="space-y-4" data-testid="admin-login-form">
        {step !== "mfa" && inp("email", "Email", "email", { autoComplete: "username" })}
        {step === "creds" && inp("password", "Password", "password", { autoComplete: "current-password" })}
        {step === "mfa" && <>{inp("code", "6-digit code from your authenticator app", "text", { inputMode: "numeric", maxLength: 6, autoComplete: "one-time-code", autoFocus: true })}</>}
        <input type="text" tabIndex={-1} className="hidden" aria-hidden="true" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
        {err && <p className="text-sm text-[var(--warn)]" role="alert" data-testid="admin-login-error">{err}</p>}
        {msg && <p className="rounded-lg bg-[var(--beige)] p-3 text-sm" data-testid="admin-reset-msg">{msg}</p>}
        <button className="btn-gold w-full" disabled={busy} data-testid="admin-login-submit">{busy ? "Please wait…" : step === "creds" ? "Continue" : step === "mfa" ? "Verify & sign in" : "Email me a secure link"}</button>
        <button type="button" className="min-h-[44px] w-full text-sm font-semibold text-[var(--gold-deep)]" onClick={() => { setErr(""); setMsg(""); setStep(step === "reset" ? "creds" : "reset"); }} data-testid="admin-reset-toggle">
          {step === "reset" ? "Back to sign in" : "First time here / forgot password?"}
        </button>
      </form>
    </AuthFrame>
  );
}

function Setup() {
  const [sp] = useSearchParams();
  const token = sp.get("token") || "";
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ password: "", confirm: "", code: "" });
  const [done, setDone] = useState(false);
  const nav = useNavigate();
  useEffect(() => { api.get("/admin/auth/setup/verify", { params: { token } }).then((r) => setInfo(r.data)).catch((e) => setErr(errMsg(e))); }, [token]);
  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (f.password !== f.confirm) return setErr("Dono passwords match nahi kar rahe.");
    try { await api.post("/admin/auth/setup/complete", { token, password: f.password, code: f.code }); setDone(true); }
    catch (x) { setErr(errMsg(x)); }
  };
  return (
    <AuthFrame title="Secure your admin access">
      {done ? <div className="space-y-4 text-center"><p>Setup complete! Ab sign in kariye.</p><button className="btn-gold" onClick={() => nav(base)}>Go to sign in</button></div> :
        !info ? <p className="text-sm text-[var(--warn)]" role="alert">{err || "Checking link…"}</p> : (
          <form onSubmit={submit} className="space-y-4" data-testid="admin-setup-form">
            <p className="text-sm">Account: <b className="font-semibold">{info.email}</b></p>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
              <li>Open Google Authenticator / Microsoft Authenticator on your phone.</li>
              <li>Scan this QR code (or type the key below).</li>
            </ol>
            <img src={info.qr} alt="Authenticator QR code" className="mx-auto h-44 w-44 rounded-lg border border-[var(--gold-line)]" />
            <p className="break-all rounded bg-[var(--cream)] p-2 text-center font-mono text-xs">{info.secret}</p>
            {[["password", "New password (10+ chars, A-z, 0-9, symbol)", "password"], ["confirm", "Confirm password", "password"], ["code", "6-digit code from the app", "text"]].map(([k, l, ty]) => (
              <div key={k}><label className="label" htmlFor={`s-${k}`}>{l}</label><input id={`s-${k}`} type={ty} className="field" autoComplete={ty === "password" ? "new-password" : "one-time-code"} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} data-testid={`admin-setup-${k}`} /></div>
            ))}
            {err && <p className="text-sm text-[var(--warn)]" role="alert">{err}</p>}
            <button className="btn-gold w-full" data-testid="admin-setup-submit">Save & finish</button>
          </form>
        )}
    </AuthFrame>
  );
}

const NAV = [["", "Dashboard", LayoutDashboard], ["products", "Products", Package], ["orders", "Orders", ShoppingCart], ["coupons", "Discount codes", TicketPercent],
  ["customers", "Customers", Users], ["messages", "Messages", Mail], ["logs", "Activity logs", ScrollText], ["settings", "Store settings", Settings]];

function Layout({ me, onLogout, children }) {
  const [notes] = useFetch("/admin/notifications");
  return (
    <div className="min-h-screen bg-[var(--cream)] md:grid md:grid-cols-[240px_1fr]" data-testid="admin-layout">
      <aside className="linen border-b border-[var(--gold-line)] md:min-h-screen md:border-b-0 md:border-r">
        <div className="flex items-center justify-between p-4 md:block">
          <img src={LOGO_URL} alt="Vastra Couture" className="h-12 w-24 object-cover mix-blend-multiply" style={{ objectPosition: "50% 44%" }} />
          <p className="text-xs text-[var(--muted)] md:mt-1">Admin · {me.email}</p>
        </div>
        <nav className="no-scrollbar flex gap-1 overflow-x-auto px-2 pb-3 md:flex-col md:overflow-visible">
          {NAV.map(([to, label, I]) => (
            <NavLink key={to} end to={`${base}/${to}`} data-testid={`admin-nav-${to || "dashboard"}`}
              className={({ isActive }) => `flex min-h-[44px] shrink-0 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-500 ${isActive ? "bg-[var(--bg)] font-semibold text-[var(--gold-deep)]" : "hover:bg-[var(--bg)]"}`}>
              <I size={20} strokeWidth={1.75} /> {label}
            </NavLink>
          ))}
          <button onClick={onLogout} className="flex min-h-[44px] shrink-0 items-center gap-3 rounded-lg px-3 text-sm hover:bg-[var(--bg)]" data-testid="admin-logout-btn"><LogOut size={20} strokeWidth={1.75} /> Logout</button>
        </nav>
      </aside>
      <div className="min-w-0">
        <div className="flex items-center justify-end gap-2 border-b border-[var(--gold-line)] bg-[var(--bg)] px-5 py-2">
          <NavLink to={`${base}/notifications`} className="icon-btn relative" aria-label="Notifications" data-testid="admin-notifications-link">
            <Bell size={20} strokeWidth={1.75} />{notes?.unread > 0 && <span className="absolute right-0.5 top-0.5 rounded-full bg-[var(--wine)] px-1.5 text-[10px] text-white">{notes.unread}</span>}
          </NavLink>
        </div>
        <main className="p-5 md:p-8">{children}</main>
      </div>
    </div>
  );
}

function Dashboard() {
  const [d] = useFetch("/admin/dashboard");
  if (!d) return null;
  const stat = (label, value, tid) => <div className={A.card}><p className="text-sm text-[var(--muted)]">{label}</p><p className="mt-1 text-2xl font-semibold" data-testid={tid}>{value}</p></div>;
  return (
    <div className="space-y-6" data-testid="admin-dashboard">
      <PageHead title="Dashboard" />
      {(!d.integrations.razorpay || !d.integrations.shiprocket) && (
        <div className="flex gap-3 rounded-xl border border-[var(--gold)] bg-[#FBF3DC] p-4 text-sm" data-testid="integration-warning">
          <AlertTriangle size={20} className="shrink-0 text-[var(--gold-deep)]" />
          <div>{!d.integrations.razorpay && <p><b className="font-semibold">Razorpay keys missing</b> — customers cannot pay yet.</p>}{!d.integrations.shiprocket && <p><b className="font-semibold">Shiprocket not connected</b> — shipping rates & auto-shipments are off.</p>}</div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stat("Total orders", d.total_orders, "stat-orders")}
        {stat("Net revenue", inr(d.revenue), "stat-revenue")}
        {stat("Products", d.products, "stat-products")}
        {stat("To pack", d.status_counts.confirmed || 0, "stat-to-pack")}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className={A.card}><h2 className="mb-3 font-semibold">Best sellers</h2>
          {d.best_sellers.length ? <ul className="space-y-2 text-sm">{d.best_sellers.map((b) => <li key={b._id} className="flex justify-between"><span>{b.name}</span><span>{b.qty} sold · {inr(b.revenue)}</span></li>)}</ul> : <p className="text-sm text-[var(--muted)]">No sales yet.</p>}
        </div>
        <div className={A.card} data-testid="low-stock-card"><h2 className="mb-3 font-semibold">Low stock alerts</h2>
          {d.low_stock.length ? <ul className="space-y-2 text-sm">{d.low_stock.map((l, i) => <li key={i} className="flex justify-between"><NavLink className="underline-offset-4 hover:underline" to={`${base}/products/${l.product_id}`}>{l.name} — {l.color} / {l.size}</NavLink><b className={l.stock === 0 ? "text-[var(--warn)]" : ""}>{l.stock} left</b></li>)}</ul> : <p className="text-sm text-[var(--muted)]">All good.</p>}
        </div>
      </div>
      <div className={A.card}><h2 className="mb-3 font-semibold">Recent orders</h2>
        {d.recent.length ? <ul className="divide-y divide-[var(--gold-line)] text-sm">{d.recent.map((o) => <li key={o.id} className="flex items-center justify-between py-2"><NavLink to={`${base}/orders/${o.id}`} className="font-medium hover:underline">#{o.id.split("-")[0].toUpperCase()} · {o.customer?.name}</NavLink><span className="flex items-center gap-3">{inr(o.total)} <StatusPill s={o.status} /></span></li>)}</ul> : <p className="text-sm text-[var(--muted)]">No orders yet.</p>}
      </div>
    </div>
  );
}

function Notifications() {
  const [d, reload] = useFetch("/admin/notifications");
  return (
    <div data-testid="admin-notifications">
      <PageHead title="Notifications"><button className="btn-outline" onClick={async () => { await run(() => api.post("/admin/notifications/read")); reload(); }} data-testid="mark-read-btn">Mark all read</button></PageHead>
      <ul className="space-y-2">{d?.items.map((n) => <li key={n.id} className={`${A.card} !p-4 text-sm ${n.read ? "" : "border-[var(--gold)]"}`}><span className="mr-2 rounded bg-[var(--beige)] px-2 py-0.5 text-xs">{n.kind}</span>{n.message}<span className="float-right text-xs text-[var(--muted)]">{fmtDate(n.at)}</span></li>)}</ul>
    </div>
  );
}

function Coupons() {
  const [list, reload] = useFetch("/admin/coupons");
  const empty = { code: "", type: "percent", value: 10, min_order: 0, max_discount: 0, usage_limit: 0, expires_at: "", active: true };
  const [f, setF] = useState(empty);
  const create = async (e) => {
    e.preventDefault();
    const body = { ...f, value: +f.value, min_order: +f.min_order, max_discount: +f.max_discount, usage_limit: +f.usage_limit, expires_at: f.expires_at ? new Date(f.expires_at + "T23:59:59").toISOString() : "" };
    if (await run(() => api.post("/admin/coupons", body), "Coupon created")) { setF(empty); reload(); }
  };
  const num = (k, l) => <div><label className="label" htmlFor={`cp-${k}`}>{l}</label><input id={`cp-${k}`} inputMode="numeric" className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, "") })} data-testid={`coupon-${k}-input`} /></div>;
  return (
    <div data-testid="admin-coupons">
      <PageHead title="Discount codes" />
      <form onSubmit={create} className={`${A.card} mb-6 grid gap-4 md:grid-cols-4`}>
        <div><label className="label" htmlFor="cp-code">Code</label><input id="cp-code" className="field uppercase" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} data-testid="coupon-code-input" /></div>
        <div><label className="label" htmlFor="cp-type">Type</label><select id="cp-type" className="field" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} data-testid="coupon-type-select"><option value="percent">Percent %</option><option value="flat">Flat ₹</option></select></div>
        {num("value", f.type === "percent" ? "Percent off (max 90)" : "Amount off (₹)")}
        {num("min_order", "Min order ₹ (0 = none)")}
        {num("max_discount", "Max discount ₹ (0 = none)")}
        {num("usage_limit", "Total uses (0 = unlimited)")}
        <div><label className="label" htmlFor="cp-exp">Expires on (optional)</label><input id="cp-exp" type="date" className="field" value={f.expires_at} onChange={(e) => setF({ ...f, expires_at: e.target.value })} data-testid="coupon-expiry-input" /></div>
        <div className="flex items-end"><button className="btn-gold w-full" data-testid="coupon-create-btn">Create code</button></div>
        <p className="text-xs text-[var(--muted)] md:col-span-4">Each customer (by email or phone) can use a code only once. Discount never exceeds the bag subtotal.</p>
      </form>
      <div className={`${A.card} overflow-x-auto !p-0`}>
        <table className="w-full min-w-[640px]"><thead className="bg-[var(--cream)]"><tr>{["Code", "Discount", "Min order", "Used", "Expires", "Active", ""].map((h) => <th key={h} className={A.th}>{h}</th>)}</tr></thead>
          <tbody>{list?.map((c) => (
            <tr key={c.code} className="border-t border-[var(--gold-line)]" data-testid={`coupon-row-${c.code}`}>
              <td className={A.td}><b className="font-semibold">{c.code}</b></td>
              <td className={A.td}>{c.type === "percent" ? `${c.value}%${c.max_discount ? ` (max ₹${c.max_discount})` : ""}` : `₹${c.value}`}</td>
              <td className={A.td}>{c.min_order ? `₹${c.min_order}` : "—"}</td>
              <td className={A.td}>{c.used_count}{c.usage_limit ? ` / ${c.usage_limit}` : ""}</td>
              <td className={A.td}>{c.expires_at ? c.expires_at.slice(0, 10) : "—"}</td>
              <td className={A.td}><button className="btn-outline !min-h-[36px] !px-3 text-xs" onClick={async () => { await run(() => api.patch(`/admin/coupons/${c.code}`, { active: !c.active })); reload(); }} data-testid={`coupon-toggle-${c.code}`}>{c.active ? "On" : "Off"}</button></td>
              <td className={A.td}><button className="text-sm text-[var(--warn)]" onClick={async () => { if (window.confirm(`Delete ${c.code}?`)) { await run(() => api.delete(`/admin/coupons/${c.code}`)); reload(); } }} data-testid={`coupon-delete-${c.code}`}>Delete</button></td>
            </tr>))}</tbody></table>
      </div>
    </div>
  );
}

function Customers() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [d, reload] = useFetch("/admin/customers", { page, q });
  const purge = async (email) => {
    if (!window.confirm(`Permanently delete all personal data for ${email}? Orders stay for accounting but become anonymous. This cannot be undone.`)) return;
    if (await run(() => api.post("/admin/customers/purge", { email }), "Customer data deleted")) reload();
  };
  return (
    <div data-testid="admin-customers">
      <PageHead title="Customers"><input className="field !w-64" placeholder="Search email" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} data-testid="customer-search" /></PageHead>
      <p className="mb-4 text-sm text-[var(--muted)]">Guest customers, grouped by email from their orders.</p>
      <div className={`${A.card} overflow-x-auto !p-0`}>
        <table className="w-full min-w-[640px]"><thead className="bg-[var(--cream)]"><tr>{["Name", "Email", "Phone", "Orders", "Spent", "Last order", ""].map((h) => <th key={h} className={A.th}>{h}</th>)}</tr></thead>
          <tbody>{d?.items.map((c) => (
            <tr key={c._id} className="border-t border-[var(--gold-line)]">
              <td className={A.td}>{c.name}</td><td className={A.td}>{c._id}</td><td className={A.td}>{c.phone}</td><td className={A.td}>{c.orders}</td><td className={A.td}>{inr(c.spent)}</td><td className={A.td}>{fmtDate(c.last_order)}</td>
              <td className={A.td}><button className="text-sm text-[var(--warn)]" onClick={() => purge(c._id)} data-testid={`customer-purge-${c._id}`}>Delete data</button></td>
            </tr>))}</tbody></table>
      </div>
      <Pager page={page} pages={d?.items.length === 20 ? page + 1 : page} set={setPage} />
    </div>
  );
}

function Messages() {
  const [d] = useFetch("/admin/messages");
  return (
    <div data-testid="admin-messages"><PageHead title="Contact messages" />
      {d?.items.length ? <ul className="space-y-3">{d.items.map((m) => <li key={m.id} className={A.card}><p className="font-semibold">{m.name} <span className="font-normal text-[var(--muted)]">· {m.email} {m.phone && `· ${m.phone}`}</span></p><p className="mt-2 whitespace-pre-line text-sm">{m.message}</p><p className="mt-2 text-xs text-[var(--muted)]">{fmtDate(m.at)}</p></li>)}</ul> : <p className="text-sm text-[var(--muted)]">No messages yet.</p>}
    </div>
  );
}

function Logs() {
  const [kind, setKind] = useState("audit");
  const [page, setPage] = useState(1);
  const [d] = useFetch("/admin/logs", { kind, page });
  return (
    <div data-testid="admin-logs">
      <PageHead title="Activity logs">
        {["audit", "security", "payment"].map((k) => <button key={k} className={k === kind ? "btn-gold !min-h-[40px]" : "btn-outline !min-h-[40px]"} onClick={() => { setKind(k); setPage(1); }} data-testid={`logs-tab-${k}`}>{k}</button>)}
      </PageHead>
      <div className={`${A.card} overflow-x-auto !p-0`}>
        <table className="w-full min-w-[640px]"><thead className="bg-[var(--cream)]"><tr>{["Time", "Event", "By / IP", "Details"].map((h) => <th key={h} className={A.th}>{h}</th>)}</tr></thead>
          <tbody>{d?.items.map((l) => (
            <tr key={l.id} className="border-t border-[var(--gold-line)]">
              <td className={A.td}>{fmtDate(l.at)}</td><td className={A.td}><b className="font-semibold">{l.action || l.event}</b></td>
              <td className={A.td}>{l.admin_email || l.ip || l.source || "—"}{l.admin_id && <span className="block text-xs text-[var(--muted)]">ID {l.admin_id.slice(0, 8)}</span>}</td>
              <td className={`${A.td} max-w-md break-words text-xs text-[var(--muted)]`}>{l.target} {JSON.stringify(l.details || { email: l.email, reason: l.reason, amount: l.amount, order: l.order_id }).slice(0, 220)}</td>
            </tr>))}</tbody></table>
      </div>
      <Pager page={page} pages={d?.items.length === 50 ? page + 1 : page} set={setPage} />
    </div>
  );
}

function StoreSettings() {
  const [s] = useFetch("/admin/settings");
  const [f, setF] = useState(null);
  useEffect(() => { if (s) setF(s); }, [s]);
  if (!f) return null;
  const fld = (k, label, help, numeric) => (
    <div><label className="label" htmlFor={`st-${k}`}>{label}</label>
      <input id={`st-${k}`} className="field" inputMode={numeric ? "numeric" : undefined} value={f[k]} onChange={(e) => setF({ ...f, [k]: numeric ? e.target.value.replace(/\D/g, "") : e.target.value })} data-testid={`settings-${k}`} />
      {help && <p className="mt-1 text-xs text-[var(--muted)]">{help}</p>}</div>
  );
  const save = (e) => { e.preventDefault(); run(() => api.put("/admin/settings", { ...f, free_shipping_above: +f.free_shipping_above, low_stock_threshold: +f.low_stock_threshold, dispatch_days: +f.dispatch_days }), "Settings saved"); };
  return (
    <form onSubmit={save} data-testid="admin-settings"><PageHead title="Store settings"><button className="btn-gold" data-testid="settings-save-btn">Save</button></PageHead>
      <div className={`${A.card} grid gap-5 md:grid-cols-2`}>
        {fld("whatsapp_number", "WhatsApp number", "Format: 91 + 10 digits, e.g. 919876543210. Empty = Instagram link used.", true)}
        {fld("contact_email", "Contact email shown on site")}
        {fld("pickup_pincode", "Pickup pincode (where parcels ship from)", "Required for shipping rates at checkout.", true)}
        {fld("pickup_location", "Shiprocket pickup location name", "Must exactly match the pickup location nickname in Shiprocket.")}
        {fld("free_shipping_above", "Free shipping above ₹ (0 = always charge shipping)", "", true)}
        {fld("low_stock_threshold", "Low stock alert when stock ≤", "", true)}
        {fld("dispatch_days", "Dispatch days added to delivery estimate", "", true)}
      </div>
    </form>
  );
}

export default function AdminApp() {
  const [me, setMe] = useState(undefined);
  const nav = useNavigate();
  const timer = useRef(null);
  useEffect(() => {
    api.get("/admin/auth/me").then((r) => { setCsrf(r.data.csrf); setMe(r.data); }).catch(() => setMe(null));
    const meta = document.createElement("meta"); meta.name = "robots"; meta.content = "noindex, nofollow"; document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  const logout = useCallback(async (why) => {
    await api.post("/admin/auth/logout").catch(() => {});
    setCsrf(""); setMe(null); nav(base);
    if (why) toast.message(why);
  }, [nav]);
  useEffect(() => {
    if (!me) return;
    let lastPing = Date.now();
    const reset = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => logout("Logged out after 30 minutes of inactivity."), 30 * 60 * 1000);
      if (Date.now() - lastPing > 4 * 60 * 1000) {
        lastPing = Date.now();
        api.get("/admin/auth/me").catch((e) => { if (e?.response?.status === 404) logout("Session expired — please sign in again."); });
      }
    };
    const evs = ["mousemove", "keydown", "click", "touchstart", "input", "scroll"];
    evs.forEach((e) => window.addEventListener(e, reset, { passive: true })); reset();
    return () => { clearTimeout(timer.current); evs.forEach((e) => window.removeEventListener(e, reset)); };
  }, [me, logout]);

  if (me === undefined) return null;
  return (
    <Routes>
      <Route path="setup" element={<Setup />} />
      <Route path="*" element={!me ? <Login onDone={setMe} /> : (
        <Layout me={me} onLogout={() => logout()}>
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<ProductsList base={base} />} />
            <Route path="products/new" element={<ProductForm base={base} />} />
            <Route path="products/:id" element={<ProductForm base={base} />} />
            <Route path="orders" element={<OrdersList base={base} />} />
            <Route path="orders/:id" element={<OrderDetail base={base} />} />
            <Route path="coupons" element={<Coupons />} />
            <Route path="customers" element={<Customers />} />
            <Route path="messages" element={<Messages />} />
            <Route path="logs" element={<Logs />} />
            <Route path="settings" element={<StoreSettings />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="*" element={<Navigate to={base} replace />} />
          </Routes>
        </Layout>
      )} />
    </Routes>
  );
}
