import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  PRODUCTS,
  CATEGORIES,
  INITIAL_BANNERS,
  INITIAL_SETTINGS,
} from '../data/mockData';

function readStoredList(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const ShopContext = createContext();

// Real page addresses, so links can be shared and refresh / Back work.
const SIMPLE_VIEWS = ['cart', 'checkout', 'account', 'wishlist', 'about', 'admin'];

function parseLocation() {
  if (typeof window === 'undefined') return { view: 'home' };
  const parts = window.location.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const hash = window.location.hash.toLowerCase();
  if (hash === '#admin' || hash === '#/admin') return { view: 'admin' };
  if (parts.length === 0) return { view: 'home' };
  const [first, second] = parts;
  const key = first.toLowerCase();
  if (key === 'product' && second) return { view: 'product', productId: second };
  if (key === 'category' && second) return { view: 'category', categoryId: second };
  if (SIMPLE_VIEWS.includes(key)) return { view: key };
  return { view: 'home' };
}

function pathFor(view, categoryId, productId) {
  if (view === 'product' && productId) return `/product/${encodeURIComponent(productId)}`;
  if (view === 'category' && categoryId) return `/category/${encodeURIComponent(categoryId)}`;
  if (SIMPLE_VIEWS.includes(view)) return `/${view}`;
  return '/';
}

const INITIAL_LOCATION = parseLocation();

export function ShopProvider({ children }) {
  // Navigation State
  const [currentView, setCurrentView] = useState(INITIAL_LOCATION.view); // home | category | product | cart | checkout | account | wishlist | about | admin
  const [activeCategory, setActiveCategory] = useState(INITIAL_LOCATION.categoryId || 'rings');
  const [selectedProduct, setSelectedProduct] = useState(
    () =>
      (INITIAL_LOCATION.productId &&
        PRODUCTS.find((p) => String(p.id) === INITIAL_LOCATION.productId)) || {
        ...(PRODUCTS[0] || {}),
        ...(INITIAL_LOCATION.productId ? { id: INITIAL_LOCATION.productId } : {}),
      }
  );

  // Data States
  const [products, setProducts] = useState(PRODUCTS);
  const [categories, setCategories] = useState(CATEGORIES);
  const [banners, setBanners] = useState(INITIAL_BANNERS);
  const [coupons, setCoupons] = useState([]);
  const [orders] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [storeSettings, setStoreSettings] = useState(INITIAL_SETTINGS);
  const [isLoading] = useState(false);

  // UI States
  const [showSplash, setShowSplash] = useState(true);
  const triggerSplash = () => setShowSplash(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState(null);
  const [postAuthView, setPostAuthView] = useState(null);

  // E-commerce cart & wishlist (Persisted locally & reconciled with live catalogue)
  const [wishlist, setWishlist] = useState(() => readStoredList('smol_wishlist_v1'));
  const [cart, setCart] = useState(() => readStoredList('smol_cart_v1'));
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [userAddresses, setUserAddresses] = useState([]);

  // Customer Authentication State (backed by HttpOnly cookie)
  const [user, setUser] = useState(null);
  const [userOrders, setUserOrders] = useState([]);
  const [authLoading, setAuthLoading] = useState(true);

  const toastTimerRef = useRef(null);
  const productsRef = useRef(products);
  useEffect(() => {
    productsRef.current = products;
  }, [products]);
  const currentViewRef = useRef(currentView);

  useEffect(() => {
    currentViewRef.current = currentView;
  }, [currentView]);

  // Keep the address bar in step with the page being shown.
  const selectedProductId = selectedProduct?.id;
  useEffect(() => {
    const next = pathFor(currentView, activeCategory, selectedProductId);
    if (window.location.pathname !== next) {
      window.history.pushState(null, '', next);
    }
  }, [currentView, activeCategory, selectedProductId]);

  // Browser Back / Forward.
  useEffect(() => {
    const onPop = () => {
      const loc = parseLocation();
      if (loc.categoryId) setActiveCategory(loc.categoryId);
      if (loc.productId) {
        setSelectedProduct((prev) =>
          String(prev?.id) === loc.productId
            ? prev
            : productsRef.current.find((p) => String(p.id) === loc.productId) || prev
        );
      }
      setCurrentView(loc.view);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('smol_wishlist_v1', JSON.stringify(wishlist));
    } catch {
      // ignore storage errors
    }
  }, [wishlist]);

  useEffect(() => {
    try {
      localStorage.setItem('smol_cart_v1', JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 4200);
  }, []);

  const loadDatabaseData = useCallback(async () => {
    try {
      const fetchJson = async (url) => {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) return null;
          return await res.json();
        } catch {
          return null;
        }
      };

      const [prodsRes, catsRes, bansRes, setsRes, cpnsRes, revsRes] = await Promise.all([
        fetchJson('/api/products'),
        fetchJson('/api/categories'),
        fetchJson('/api/banners'),
        fetchJson('/api/settings'),
        fetchJson('/api/coupons'),
        fetchJson('/api/reviews'),
      ]);

      if (Array.isArray(prodsRes)) {
        setProducts(prodsRes);
        setSelectedProduct((prev) => {
          if (!prev) return prodsRes[0] || null;
          return prodsRes.find((p) => String(p.id) === String(prev.id)) || prodsRes[0] || prev;
        });
        if (prodsRes.length > 0) {
          const liveById = new Map(prodsRes.map((p) => [p.id, p]));
          setCart((prev) =>
            prev
              .map((item) => {
                const fresh = item?.product?.id ? liveById.get(item.product.id) : null;
                return fresh ? { ...item, product: fresh } : null;
              })
              .filter(Boolean)
          );
          setWishlist((prev) => prev.filter((id) => liveById.has(id)));
        }
      }
      if (Array.isArray(catsRes)) {
        setCategories(catsRes);
      }
      if (Array.isArray(bansRes)) {
        setBanners(bansRes);
      }
      if (setsRes && typeof setsRes === 'object') {
        setStoreSettings((prev) => ({ ...prev, ...setsRes }));
      }
      if (Array.isArray(cpnsRes)) {
        setCoupons(cpnsRes);
      }
      if (Array.isArray(revsRes)) {
        setReviews(revsRes);
      }

      try {
        const ordRes = await fetch('/api/auth/orders', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (ordRes.ok) {
          const myOrds = await ordRes.json();
          if (Array.isArray(myOrds)) setUserOrders(myOrds);
        }
      } catch {
        // Ignore unauthenticated or offline order sync error
      }
    } catch (err) {
      console.warn('API sync silent fallback to built-in catalogue:', err);
    }
  }, []);

  const fetchAuthenticatedProfile = useCallback(async () => {
    try {
      const [meRes, ordRes] = await Promise.all([
        fetch('/api/auth/me', {
          cache: 'no-store',
          credentials: 'same-origin',
        }),
        fetch('/api/auth/orders', {
          cache: 'no-store',
          credentials: 'same-origin',
        }),
      ]);

      if (meRes.status === 401) {
        setUser(null);
        setUserOrders([]);
        return;
      }

      if (meRes.ok) {
        const meData = await meRes.json();
        setUser(meData.user || null);
      }
      if (ordRes.ok) {
        const myOrders = await ordRes.json();
        if (Array.isArray(myOrders)) setUserOrders(myOrders);
      }
    } catch {
      // keep existing state on transient offline failure
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem('smol_auth_token');
    } catch {
      // ignore
    }
    const bootstrap = async () => {
      await Promise.all([fetchAuthenticatedProfile(), loadDatabaseData()]);
    };
    bootstrap();

    let lastSyncAt = Date.now();
    const syncIfStale = () => {
      if (currentViewRef.current === 'admin') return;
      if (Date.now() - lastSyncAt > 2000) {
        lastSyncAt = Date.now();
        loadDatabaseData();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncIfStale();
    };
    const handleFocus = () => syncIfStale();
    const handleStorage = (e) => {
      if (e.key === 'smol_cms_updated_at') {
        lastSyncAt = Date.now();
        loadDatabaseData();
      }
    };

    let channel = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('smol-cms-sync');
        channel.onmessage = () => {
          lastSyncAt = Date.now();
          loadDatabaseData();
        };
      } catch {
        channel = null;
      }
    }

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('storage', handleStorage);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('storage', handleStorage);
      if (channel) channel.close();
    };
  }, [fetchAuthenticatedProfile, loadDatabaseData]);

  const refreshDataAndBroadcast = useCallback(async () => {
    await loadDatabaseData();
    try {
      localStorage.setItem('smol_cms_updated_at', String(Date.now()));
    } catch {
      // ignore storage errors
    }
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel('smol-cms-sync');
        ch.postMessage({ type: 'cms-updated', at: Date.now() });
        ch.close();
      } catch {
        // ignore
      }
    }
  }, [loadDatabaseData]);

  // Wishlist actions
  const toggleWishlist = (productId) => {
    setWishlist((prev) => {
      const exists = prev.includes(productId);
      if (exists) {
        showToast('Removed from Wishlist');
        return prev.filter((id) => id !== productId);
      }
      showToast('Added to Wishlist ✨');
      return [...prev, productId];
    });
  };

  const isWishlisted = (productId) => wishlist.includes(productId);

  // Cart actions
  const addToCart = (product, size = null, quantity = 1) => {
    const qty = Math.max(1, Number(quantity) || 1);
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.product.id === product.id && item.size === size
      );
      if (existingIndex > -1) {
        const next = [...prev];
        next[existingIndex] = { ...next[existingIndex], quantity: next[existingIndex].quantity + qty };
        return next;
      }
      return [...prev, { product, size, quantity: qty }];
    });
    showToast(`Added ${product.name} to Bag`);
  };

  const updateCartQuantity = (productId, size, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId && item.size === size) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean)
    );
  };

  const removeFromCart = (productId, size) => {
    setCart((prev) =>
      prev.filter((item) => !(item.product.id === productId && item.size === size))
    );
    showToast('Item removed from Bag');
  };

  // Exact Cart Calculations (no forced discounts, no negative totals)
  const cartCalculations = useMemo(() => {
    const subtotal = cart.reduce(
      (acc, item) => acc + Math.round(Number(item.product.price || 0)) * Number(item.quantity || 1),
      0
    );

    let discount = 0;
    if (appliedCoupon && subtotal > 0) {
      const minOrder = Number(appliedCoupon.min_order || 0);
      if (subtotal >= minOrder) {
        const val = Number(appliedCoupon.discount_value ?? appliedCoupon.discount ?? 0);
        discount =
          appliedCoupon.discount_type === 'percent'
            ? Math.min(subtotal, Math.round((subtotal * val) / 100))
            : Math.min(subtotal, Math.round(val));
      }
    }

    const threshold = parseFloat(storeSettings.free_shipping_threshold) || 1000;
    const shipping = subtotal === 0 || subtotal >= threshold ? 0 : 99;
    const total = Math.max(0, subtotal - discount + shipping);
    const totalItems = cart.reduce((acc, item) => acc + Number(item.quantity || 1), 0);

    return { subtotal, discount, shipping, total, totalItems };
  }, [cart, appliedCoupon, storeSettings]);

  // Place order directly into DB
  const placeOrder = async ({
    customerName,
    customerEmail,
    customerPhone,
    deliveryAddress,
    paymentMethod,
    orderSource,
  }) => {
    const activeCouponCode =
      appliedCoupon && cartCalculations.discount > 0 ? appliedCoupon.code : null;

    const orderPayload = {
      customerName: customerName || user?.name || 'Guest',
      customerEmail: customerEmail || user?.email || '',
      customerPhone: customerPhone || user?.phone || '',
      deliveryAddress: deliveryAddress || userAddresses[0] || {},
      items: cart.map((i) => ({
        id: i.product.id,
        name: i.product.name,
        price: Math.round(Number(i.product.price)),
        size: i.size,
        quantity: Number(i.quantity || 1),
      })),
      couponCode: activeCouponCode,
      paymentMethod: paymentMethod || 'UPI',
      orderSource: orderSource || 'website',
    };

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(orderPayload),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCart([]);
        setAppliedCoupon(null);
        await loadDatabaseData();
        return data;
      }
      showToast(data?.error || 'Could not place your order. Please verify stock and details.');
      return null;
    } catch {
      showToast('Unable to reach server to place order. Please try again.');
      return null;
    }
  };

  // Navigation helpers
  const navigateToProduct = (product) => {
    setSelectedProduct(product);
    setCurrentView('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToCategory = (catId = 'rings') => {
    setActiveCategory(catId);
    setCurrentView('category');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateTo = (view) => {
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const requireAuthForCheckout = useCallback(() => {
    if (user) {
      setCurrentView('checkout');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    }
    setPostAuthView('checkout');
    showToast('Please sign in or create an account to continue to checkout');
    setCurrentView('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return false;
  }, [user, showToast]);

  // Validate coupon strictly against Admin-created coupons in DB
  const applyCouponCode = async (code) => {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) {
      showToast('Please enter a coupon code');
      return false;
    }

    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleanCode, subtotal: cartCalculations.subtotal }),
      });
      const data = await res.json();
      if (res.ok && data.valid && data.coupon) {
        setAppliedCoupon({ ...data.coupon, discount: data.discount });
        showToast(`Coupon ${data.coupon.code} applied: ₹${data.discount.toLocaleString('en-IN')} OFF!`);
        return true;
      }
      showToast(data.error || 'Invalid or inactive coupon code');
      return false;
    } catch {
      // Offline fallback against loaded coupons
      const match = coupons.find((c) => c.code.toUpperCase() === cleanCode && c.is_active);
      if (!match) {
        showToast('Invalid or inactive coupon code');
        return false;
      }
      if (cartCalculations.subtotal < Number(match.min_order || 0)) {
        showToast(`Minimum order ₹${Number(match.min_order).toLocaleString('en-IN')} required`);
        return false;
      }
      const disc =
        match.discount_type === 'percent'
          ? Math.min(cartCalculations.subtotal, Math.round((cartCalculations.subtotal * Number(match.discount_value)) / 100))
          : Math.min(cartCalculations.subtotal, Math.round(Number(match.discount_value)));
      setAppliedCoupon({ ...match, discount: disc });
      showToast(`Coupon ${match.code} applied: ₹${disc.toLocaleString('en-IN')} OFF!`);
      return true;
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    showToast('Coupon removed');
  };

  const finalizeExternalOrder = async () => {
    setCart([]);
    setAppliedCoupon(null);
    await loadDatabaseData();
  };

  // Auth Actions (backed by HttpOnly session cookies)
  const saveAuthSession = async (nextUser) => {
    setUser(nextUser);
    try {
      const ordRes = await fetch('/api/auth/orders', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (ordRes.ok) {
        const myOrders = await ordRes.json();
        if (Array.isArray(myOrders)) setUserOrders(myOrders);
      }
    } catch {
      // ignore
    }
  };

  const registerUser = async ({ email, password, phone, name }) => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email, password, phone, name }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not create account' };
      }
      await saveAuthSession(data.user);
      showToast(`Welcome to SMOL, ${data.user.name || data.user.email}!`);
      return { ok: true, user: data.user };
    } catch {
      return { ok: false, error: 'Unable to connect to server' };
    }
  };

  const loginUser = async ({ email, password }) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Invalid email or password' };
      }
      await saveAuthSession(data.user);
      showToast(`Welcome back, ${data.user.name || data.user.email}`);
      return { ok: true, user: data.user };
    } catch {
      return { ok: false, error: 'Unable to connect to server' };
    }
  };

  const logoutUser = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // ignore
    }
    setUser(null);
    setUserOrders([]);
    showToast('Signed out of your account');
  };

  const deleteAccount = async (password) => {
    try {
      const res = await fetch('/api/auth/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { success: false, error: data.error || 'Could not delete your account' };
      setUser(null);
      setUserOrders([]);
      setUserAddresses([]);
      showToast('Your account has been deleted');
      return { success: true };
    } catch {
      return { success: false, error: 'Unable to reach the server. Please try again.' };
    }
  };

  const requestPasswordReset = async (email) => {
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      return { ok: res.ok, status: res.status, data };
    } catch {
      return { ok: false, status: 0, data: { error: 'Unable to connect to server' } };
    }
  };

  const confirmPasswordReset = async ({ email, code, newPassword }) => {
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code, newPassword }),
      });
      const data = await res.json();
      return { ok: res.ok, status: res.status, data };
    } catch {
      return { ok: false, status: 0, data: { error: 'Unable to connect to server' } };
    }
  };

  const updateUserProfile = async ({ name, phone }) => {
    if (!user) return { ok: false, error: 'Not authenticated' };
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Failed to update profile' };
      }
      setUser(data.user);
      showToast('Profile updated successfully');
      return { ok: true, user: data.user };
    } catch {
      return { ok: false, error: 'Unable to connect to server' };
    }
  };

  const submitWebsiteReview = async ({ rating, title, comment, location }) => {
    if (!user) {
      return { ok: false, error: 'Please sign in with a registered account to submit a review' };
    }
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, title, comment, location }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not publish review' };
      }
      if (!data.pendingModeration) {
        setReviews((prev) => [data, ...prev]);
      }
      showToast(data.message || 'Thank you! Your review has been submitted for approval.');
      return { ok: true, review: data, message: data.message };
    } catch {
      return { ok: false, error: 'Unable to connect to server' };
    }
  };

  return (
    <ShopContext.Provider
      value={{
        currentView,
        setCurrentView: navigateTo,
        postAuthView,
        setPostAuthView,
        requireAuthForCheckout,
        activeCategory,
        setActiveCategory: navigateToCategory,
        selectedProduct,
        setSelectedProduct: navigateToProduct,
        products,
        categories,
        banners,
        coupons,
        orders,
        reviews,
        storeSettings,
        refreshData: refreshDataAndBroadcast,
        wishlist,
        toggleWishlist,
        isWishlisted,
        cart,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        cartCalculations,
        appliedCoupon,
        applyCouponCode,
        removeCoupon,
        placeOrder,
        finalizeExternalOrder,
        selectedAddressId,
        setSelectedAddressId,
        userAddresses,
        setUserAddresses,
        isMobileMenuOpen,
        setIsMobileMenuOpen,
        isSearchOpen,
        setIsSearchOpen,
        searchQuery,
        setSearchQuery,
        toastMessage,
        showToast,
        user,
        authLoading,
        userOrders,
        registerUser,
        loginUser,
        logoutUser,
        deleteAccount,
        requestPasswordReset,
        confirmPasswordReset,
        updateUserProfile,
        submitWebsiteReview,
        showSplash,
        setShowSplash,
        triggerSplash,
        isLoading,
      }}
    >
      {children}
    </ShopContext.Provider>
  );
}

// oxlint-disable-next-line react/only-export-components
export function useShop() {
  const context = useContext(ShopContext);
  if (!context) {
    throw new Error('useShop must be used within a ShopProvider');
  }
  return context;
}
