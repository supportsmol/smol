import React, { useEffect, Suspense, lazy } from 'react';
import { ShopProvider, useShop } from './context/ShopContext';
import Navbar from './components/Navbar';
import MobileBottomNav from './components/MobileBottomNav';
import Footer from './components/Footer';
import SplashScreen from './components/SplashScreen';
import HomeView from './views/HomeView';

const CategoryView = lazy(() => import('./views/CategoryView'));
const ProductDetailView = lazy(() => import('./views/ProductDetailView'));
const CartView = lazy(() => import('./views/CartView'));
const CheckoutView = lazy(() => import('./views/CheckoutView'));
const AccountView = lazy(() => import('./views/AccountView'));
const WishlistView = lazy(() => import('./views/WishlistView'));
const AdminView = lazy(() => import('./views/AdminView'));
const AboutView = lazy(() => import('./views/AboutView'));

function ViewFallback() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center p-8 text-xs text-rustic">
      Loading...
    </div>
  );
}

function MainContent() {
  const {
    currentView,
    setCurrentView,
    selectedProduct,
    toastMessage,
    showSplash,
    setShowSplash,
    storeSettings,
  } = useShop();

  // URL routing for admin (/admin, #admin, ?admin)
  useEffect(() => {
    const isPathAdmin = window.location.pathname.toLowerCase().includes('admin');
    const isHashAdmin = window.location.hash.toLowerCase().includes('admin');
    const isSearchAdmin = window.location.search.toLowerCase().includes('admin');
    if (isPathAdmin || isHashAdmin || isSearchAdmin) {
      if (setShowSplash) setShowSplash(false);
      setCurrentView('admin');
    }
    // Run once on initial mount for URL-based admin navigation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (currentView === 'admin') {
    return (
      <div className="min-h-screen bg-[#FAF9F7]">
        <Suspense fallback={<ViewFallback />}>
          <AdminView />
        </Suspense>
        {toastMessage && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-stone-charcoal text-white px-5 py-2.5 rounded-full text-xs font-semibold shadow-floating border border-golden/30 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-golden animate-pulse" />
            <span>{toastMessage}</span>
          </div>
        )}
      </div>
    );
  }

  const splashEnabled =
    storeSettings.splash_enabled !== '0' && storeSettings.splash_enabled !== 'false';

  return (
    <div className="min-h-screen flex flex-col bg-white text-stone-charcoal selection:bg-burgundy selection:text-white">
      {/* Splash Screen from Database Settings */}
      {showSplash && splashEnabled && (
        <SplashScreen
          videoSrc={storeSettings.splash_video || '/assets/splash-screen.mp4'}
          autoDismissDuration={parseInt(storeSettings.splash_duration || '4000', 10)}
          onComplete={() => setShowSplash(false)}
        />
      )}

      {/* Navbar with Sticky Announcement & Mobile/Desktop header */}
      <Navbar />

      {/* Main View Router */}
      <main className="flex-1 w-full">
        <Suspense fallback={<ViewFallback />}>
          {currentView === 'home' && <HomeView />}
          {currentView === 'category' && <CategoryView />}
          {currentView === 'product' && <ProductDetailView key={selectedProduct?.id} />}
          {currentView === 'cart' && <CartView />}
          {currentView === 'checkout' && <CheckoutView />}
          {currentView === 'account' && <AccountView />}
          {currentView === 'wishlist' && <WishlistView />}
          {currentView === 'about' && <AboutView />}
        </Suspense>
      </main>

      {/* Footer */}
      <Footer />

      {/* Mobile Fixed Bottom Navigation Bar */}
      <MobileBottomNav />

      {/* Global Interactive Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-stone-charcoal/95 backdrop-blur-md text-white px-5 py-2.5 rounded-full text-xs font-medium shadow-floating border border-golden/30 flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <span className="w-2 h-2 rounded-full bg-golden animate-pulse" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ShopProvider>
      <MainContent />
    </ShopProvider>
  );
}
