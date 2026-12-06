import { useEffect, useState } from "react";
import { api, errMsg } from "@/lib/api";
import { toast } from "sonner";

export const A = {
  card: "rounded-xl border border-[var(--gold-line)] bg-white p-5",
  th: "px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-[var(--muted)]",
  td: "px-3 py-2.5 align-top text-sm",
};

export function useFetch(url, params) {
  const [data, setData] = useState(null);
  const [tick, setTick] = useState(0);
  const key = JSON.stringify(params || {});
  useEffect(() => {
    let live = true;
    api.get(url, { params }).then((r) => live && setData(r.data)).catch((e) => { if (live) { setData(null); toast.error(errMsg(e)); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, key, tick]);
  return [data, () => setTick((x) => x + 1)];
}

export async function run(fn, ok) {
  try { const r = await fn(); if (ok) toast.success(ok); return r; }
  catch (e) { toast.error(errMsg(e)); return null; }
}

export const PageHead = ({ title, children }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
    <h1 className="font-display text-3xl font-semibold text-[var(--wine)]">{title}</h1>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);

export const Pager = ({ page, pages, set }) => pages > 1 && (
  <div className="mt-4 flex items-center justify-end gap-2 text-sm">
    <button className="btn-outline !min-h-[40px]" disabled={page <= 1} onClick={() => set(page - 1)} data-testid="pager-prev">Prev</button>
    <span>{page} / {pages}</span>
    <button className="btn-outline !min-h-[40px]" disabled={page >= pages} onClick={() => set(page + 1)} data-testid="pager-next">Next</button>
  </div>
);

export const StatusPill = ({ s }) => {
  const c = { confirmed: "bg-[#F3E7C4]", packed: "bg-[#EFE8DC]", shipped: "bg-[#E6EFE0]", out_for_delivery: "bg-[#DCEBD5]", delivered: "bg-[#CFE6C8]", cancelled: "bg-[#F5DDD6]" }[s] || "bg-[var(--beige)]";
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${c}`}>{(s || "").replaceAll("_", " ")}</span>;
};

export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");
