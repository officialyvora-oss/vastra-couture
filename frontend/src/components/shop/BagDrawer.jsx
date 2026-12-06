import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Minus, Plus, Trash2, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useLang } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { img, inr } from "@/lib/api";
import { Divider } from "@/components/brand/BrandIcons";

export function BagDrawer() {
  const { t, lang } = useLang();
  const { cart, bagOpen, setBagOpen, setQty, removeItem, subtotal, syncCart } = useStore();
  const nav = useNavigate();
  useEffect(() => {
    if (!bagOpen || !cart.length) return;
    syncCart().then((d) => {
      (d.problems || []).forEach((p) => toast.warning(p.reason === "reduced" ? `${p.name}: sirf ${p.available} available — quantity update kar di.` : `${p.name || "Ek item"} ab available nahi hai — bag se hata diya.`));
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bagOpen]);

  return (
    <Sheet open={bagOpen} onOpenChange={setBagOpen}>
      <SheetContent side="right" className="flex w-[92vw] max-w-md flex-col border-l border-[var(--gold-line)] bg-[var(--bg)] p-0" data-testid="bag-drawer">
        <div className="linen px-5 py-5">
          <SheetTitle className="h-display text-2xl text-[var(--wine)]">{t("yourBag")}</SheetTitle>
        </div>
        <div className="block-border" />
        {cart.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center" data-testid="bag-empty">
            <ShoppingBag size={36} strokeWidth={1.3} className="text-[var(--gold-rich)]" />
            <p className="h-sub text-xl">{t("bagEmpty")}</p>
            <p className="text-sm text-[var(--muted)]">{t("bagEmptySub")}</p>
            <button className="btn-outline mt-2" onClick={() => { setBagOpen(false); nav("/shop"); }} data-testid="bag-shop-btn">{t("shopAll")}</button>
          </div>
        ) : (
          <>
            <ul className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {cart.map((x) => (
                <li key={x.variant_id} className="flex gap-3" data-testid={`bag-item-${x.variant_id}`}>
                  <Link to={`/product/${x.slug}`} onClick={() => setBagOpen(false)} className="h-28 w-20 shrink-0 overflow-hidden rounded-[10px] border border-[var(--gold-line)] bg-[var(--cream)]">
                    {x.image && <img src={img(x.image)} alt="" className="h-full w-full object-cover" loading="lazy" />}
                  </Link>
                  <div className="flex flex-1 flex-col">
                    <p className="font-medium leading-snug">{lang === "hi" && x.name_hi ? x.name_hi : x.name}</p>
                    <p className="text-sm text-[var(--muted)]">{x.color} · {x.size}</p>
                    <p className="text-sm font-semibold text-[var(--wine)]">{inr(x.price)}</p>
                    <div className="mt-auto flex items-center justify-between">
                      <div className="flex items-center rounded-full border border-[var(--gold-line)]" role="group" aria-label={t("qty")}>
                        <button className="icon-btn" onClick={() => setQty(x.variant_id, x.qty - 1)} disabled={x.qty <= 1} aria-label="Decrease quantity" data-testid={`bag-qty-minus-${x.variant_id}`}><Minus size={16} /></button>
                        <span className="w-6 text-center text-sm" data-testid={`bag-qty-${x.variant_id}`}>{x.qty}</span>
                        <button className="icon-btn" onClick={() => setQty(x.variant_id, x.qty + 1)} disabled={x.qty >= (x.max || 10)} aria-label="Increase quantity" data-testid={`bag-qty-plus-${x.variant_id}`}><Plus size={16} /></button>
                      </div>
                      <button className="icon-btn" onClick={() => removeItem(x.variant_id)} aria-label={t("remove")} data-testid={`bag-remove-${x.variant_id}`}><Trash2 size={18} strokeWidth={1.6} /></button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="space-y-3 border-t border-[var(--gold-line)] bg-[var(--cream)] px-5 py-5">
              <div className="flex justify-between text-lg"><span>{t("subtotal")}</span><span className="font-semibold" data-testid="bag-subtotal">{inr(subtotal)}</span></div>
              <p className="text-sm text-[var(--muted)]">{t("shippingAtCheckout")}</p>
              <Divider />
              <button className="btn-gold w-full" onClick={() => { setBagOpen(false); nav("/checkout"); }} data-testid="bag-checkout-btn">{t("checkout")}</button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
