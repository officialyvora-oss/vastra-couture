import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";

const StoreCtx = createContext(null);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

export function StoreProvider({ children }) {
  const [cart, setCart] = useState(() => read("vc_cart", []));
  const [wishlist, setWishlist] = useState(() => read("vc_wish", []));
  const [bagOpen, setBagOpen] = useState(false);
  const [settings, setSettings] = useState({ whatsapp_number: "", instagram: "vastra_couture_24", size_guide: undefined });
  const [categories, setCategories] = useState([]);

  useEffect(() => { localStorage.setItem("vc_cart", JSON.stringify(cart)); }, [cart]);
  useEffect(() => { localStorage.setItem("vc_wish", JSON.stringify(wishlist)); }, [wishlist]);
  useEffect(() => {
    api.get("/settings/public").then((r) => setSettings(r.data)).catch(() => {});
    api.get("/categories").then((r) => setCategories(r.data)).catch(() => {});
  }, []);

  const addItem = useCallback((item) => {
    setCart((c) => {
      const ex = c.find((x) => x.variant_id === item.variant_id);
      if (ex) return c.map((x) => (x.variant_id === item.variant_id ? { ...x, qty: Math.min(x.qty + item.qty, item.max || 10, 10) } : x));
      return [...c, { ...item, qty: Math.min(item.qty, item.max || 10, 10) }];
    });
  }, []);
  const setQty = useCallback((vid, qty) => setCart((c) => c.map((x) => (x.variant_id === vid ? { ...x, qty: Math.max(1, Math.min(qty, x.max || 10, 10)) } : x))), []);
  const removeItem = useCallback((vid) => setCart((c) => c.filter((x) => x.variant_id !== vid)), []);
  const clearCart = useCallback(() => setCart([]), []);

  // Sync bag with server-side stock and prices; returns list of human messages about changes.
  const syncCart = useCallback(async (items) => {
    const list = items || read("vc_cart", []);
    if (!list.length) return { lines: [], problems: [] };
    const { data } = await api.post("/cart/validate", {
      items: list.map((x) => ({ product_id: x.product_id, variant_id: x.variant_id, qty: x.qty })),
    });
    if (!items) {
      setCart((c) => c
        .filter((x) => data.lines.some((l) => l.variant_id === x.variant_id))
        .map((x) => {
          const l = data.lines.find((y) => y.variant_id === x.variant_id);
          return { ...x, qty: l.qty, price: l.price, max: l.available };
        }));
    }
    return data;
  }, []);

  const toggleWish = useCallback((p) => setWishlist((w) => (w.some((x) => x.id === p.id) ? w.filter((x) => x.id !== p.id) : [...w, p])), []);

  const value = useMemo(() => ({
    cart, addItem, setQty, removeItem, clearCart, syncCart, bagOpen, setBagOpen,
    wishlist, toggleWish, settings, categories,
    count: cart.reduce((s, x) => s + x.qty, 0),
    subtotal: cart.reduce((s, x) => s + x.qty * x.price, 0),
  }), [cart, addItem, setQty, removeItem, clearCart, syncCart, bagOpen, wishlist, toggleWish, settings, categories]);

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export const useStore = () => useContext(StoreCtx);
