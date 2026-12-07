import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Outlet, useLocation } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { LangProvider } from "@/lib/i18n";
import { StoreProvider } from "@/lib/store";
import { ADMIN_PATH } from "@/lib/api";
import { Header, WhatsAppFloat } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { BagDrawer } from "@/components/shop/BagDrawer";
import Home from "@/pages/Home";
import Listing from "@/pages/Listing";
import Product from "@/pages/Product";
import Checkout from "@/pages/Checkout";
import NotFound from "@/pages/NotFound";
import { OrderConfirmation, Track } from "@/pages/Orders";
import { About, Contact, Wishlist, SizeGuidePage, ShippingReturns, Privacy, Terms, FabricCare, Faqs } from "@/pages/InfoPages";

const AdminApp = lazy(() => import("@/admin/AdminApp"));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function Shell() {
  return (
    <div className="paper flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">Skip to content</a>
      <Header />
      <main id="main" className="flex-1"><Outlet /></main>
      <Footer />
      <BagDrawer />
      <WhatsAppFloat />
    </div>
  );
}

export default function App() {
  return (
    <LangProvider>
      <StoreProvider>
        <BrowserRouter>
          <ScrollTop />
          <Routes>
            {ADMIN_PATH && <Route path={`/${ADMIN_PATH}/*`} element={<Suspense fallback={null}><AdminApp /></Suspense>} />}
            <Route element={<Shell />}>
              <Route path="/" element={<Home />} />
              <Route path="/shop" element={<Listing mode="all" />} />
              <Route path="/category/:slug" element={<Listing mode="category" />} />
              <Route path="/occasion/:slug" element={<Listing mode="occasion" />} />
              <Route path="/new-arrivals" element={<Listing mode="new" />} />
              <Route path="/product/:slug" element={<Product />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/order/:id" element={<OrderConfirmation />} />
              <Route path="/track" element={<Track />} />
              <Route path="/wishlist" element={<Wishlist />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/shipping-returns" element={<ShippingReturns />} />
              <Route path="/size-guide" element={<SizeGuidePage />} />
              <Route path="/fabric-care" element={<FabricCare />} />
              <Route path="/faqs" element={<Faqs />} />
              <Route path="/privacy-policy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
        <Toaster position="top-center" toastOptions={{ style: { background: "#FDFBF7", border: "1px solid #E3D3B4", color: "#2D241E", fontFamily: "'Baloo 2', sans-serif" } }} />
      </StoreProvider>
    </LangProvider>
  );
}
