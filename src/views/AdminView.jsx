import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Image as ImageIcon,
  Package,
  ShoppingBag,
  Settings,
  Plus,
  Minus,
  Trash2,
  Edit,
  X,
  Upload,
  ExternalLink,
  RefreshCw,
  TrendingUp,
  AlertCircle,
  Type,
  Layers,
  Tag,
  Menu,
  MapPin,
  CheckCircle2,
  Truck,
  Lock,
  LogOut,
  MessageSquare,
  Users,
  Star,
  Sparkles,
  ArrowUpCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Film,
} from 'lucide-react';
import { useShop } from '../context/ShopContext';
import SmolLogo from '../components/SmolLogo';

const BANNER_SECTIONS = [
  {
    id: 'hero',
    step: '1',
    label: 'Top Hero Slideshow',
    shortLabel: '1. Hero Slideshow',
    description: 'Full-width photo or video slider at the very top of your homepage.',
    canAdd: true,
    addLabel: 'Add Hero Slide',
    minKeep: 1,
    gridCols: 'md:grid-cols-2',
    aspectClass: 'aspect-[16/8]',
  },
  {
    id: 'timeless',
    step: '2',
    label: 'Below Categories Promo Banner',
    shortLabel: '2. Below Categories',
    description: 'Full-width warm-beige banner right below the burgundy Categories row.',
    canAdd: false,
    minKeep: 1,
    gridCols: 'md:grid-cols-2',
    aspectClass: 'aspect-[16/8]',
  },
  {
    id: 'new_arrivals',
    step: '3',
    label: 'New Arrivals (3-Card Showcase)',
    shortLabel: '3. New Arrivals',
    description: 'The 3-photo block under New Arrivals. Card #1 is the tall left image, #2 is top-right, #3 is bottom-right.',
    canAdd: true,
    addLabel: 'Add New Arrivals Card',
    minKeep: 3,
    gridCols: 'md:grid-cols-3',
    aspectClass: 'aspect-[4/3]',
  },
  {
    id: 'spotlight',
    step: '4',
    label: 'Featured Spotlights (4-Card Grid)',
    shortLabel: '4. Featured Spotlights',
    description: 'The 2-column staggered image showcase below Bestsellers ("Featured Spotlights").',
    canAdd: true,
    addLabel: 'Add Spotlight Card',
    minKeep: 2,
    gridCols: 'md:grid-cols-2',
    aspectClass: 'aspect-[16/10]',
  },
  {
    id: 'favorite_designs',
    step: '5',
    label: 'Our Favorite Designs (3D Carousel)',
    shortLabel: '5. Favorite Designs',
    description: 'The 3D stacked card carousel below "The Story of SMOL". Upload custom photos and link each card to a Product or Category.',
    canAdd: true,
    addLabel: 'Add Favorite Slide',
    minKeep: 1,
    gridCols: 'sm:grid-cols-2 md:grid-cols-3',
    aspectClass: 'aspect-[4/5]',
  },
  {
    id: 'inner_circle',
    step: '6',
    label: 'Pre-Footer Split Banner',
    shortLabel: '6. Pre-Footer Split',
    description: 'Half-photo, half-emerald green banner right above the Footer.',
    canAdd: false,
    minKeep: 1,
    gridCols: 'md:grid-cols-2',
    aspectClass: 'aspect-[16/8]',
  },
  {
    id: 'category_banner',
    step: '7',
    label: 'Category Page Top Banner',
    shortLabel: '7. Category Page Header',
    description: 'Top header image shown inside Category pages (Rings, Earrings, Necklaces, etc.).',
    canAdd: false,
    minKeep: 1,
    gridCols: 'md:grid-cols-2',
    aspectClass: 'aspect-[16/8]',
  },
];

const BANNER_TYPE_LABELS = {
  hero: 'Top Hero Slideshow',
  timeless: 'Below Categories Promo Banner',
  new_arrivals: 'New Arrivals — 3-Card Showcase',
  spotlight: 'Featured Spotlights — Card Grid',
  favorite_designs: 'Our Favorite Designs — 3D Carousel',
  inner_circle: 'Pre-Footer Split Banner',
  category_banner: 'Category Page Top Banner',
};

const BANNER_USAGE_NOTES = {
  hero: 'Displays full-bleed photo or MP4/WebM video in the top carousel. Clicking opens the Target Category (title & subtitle are used for accessibility/alt text).',
  new_arrivals: 'Powers the 3-card New Arrivals editorial layout (Order #1 = Left Tall Card, Order #2 = Top-Right Card, Order #3 = Bottom-Right Card). Displays Image + Title.',
  timeless: 'Displays full-bleed background below Categories using Title, Badge, Subtitle, and Image with 2 product cards layered over it.',
  spotlight: 'Displays in the 2-column Featured Spotlights staggered showcase below Bestsellers. Uses Image + Title + Target Category.',
  favorite_designs: 'Displays as a portrait card in the "Our Favorite Designs" 3D stacked carousel. Upload custom photography and pick any Product or Category to open when tapped.',
  inner_circle: 'Displays right before the Footer using Badge, Title, Subtitle, Button Text (CTA), Image, and Target Category.',
  category_banner: 'Displays as the top header banner inside Category pages using Badge, Subtitle, and Image.',
};

// Coupon expiry is picked as a calendar date and lasts until the end of that day (India time).
const couponDateToInput = (val) => (val ? String(val).slice(0, 10) : '');
const couponInputToDate = (val) => (val ? `${val}T23:59:59+05:30` : '');

export default function AdminView() {
  const { setCurrentView, showToast, refreshData } = useShop();

  const [adminUser, setAdminUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [showAdminLoginPass, setShowAdminLoginPass] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [adminAuthMode, setAdminAuthMode] = useState('login'); // 'login' | 'forgot'
  const [adminForgotStep, setAdminForgotStep] = useState(1);
  const [adminForgotEmail, setAdminForgotEmail] = useState('');
  const [adminForgotCode, setAdminForgotCode] = useState('');
  const [adminForgotNewPass, setAdminForgotNewPass] = useState('');
  const [adminForgotConfirmPass, setAdminForgotConfirmPass] = useState('');
  const [showAdminForgotNewPass, setShowAdminForgotNewPass] = useState(false);
  const [showAdminForgotConfirmPass, setShowAdminForgotConfirmPass] = useState(false);
  const [adminForgotLoading, setAdminForgotLoading] = useState(false);
  const [adminForgotInfo, setAdminForgotInfo] = useState('');
  const [adminForgotSuccess, setAdminForgotSuccess] = useState('');

  const [activeTab, setActiveTab] = useState('dashboard');
  const [bannerFilter, setBannerFilter] = useState('all');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [dbMode, setDbMode] = useState('checking'); // checking | mysql | sqlite | offline
  const [dbError, setDbError] = useState('');

  const [stats, setStats] = useState({ totalOrders: 0, totalRevenue: 0, totalProducts: 0, lowStockCount: 0 });
  const [banners, setBanners] = useState([]);
  const [products, setProducts] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [orders, setOrders] = useState([]);
  const [categories, setCategories] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [settings, setSettings] = useState({});

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showRulePass, setShowRulePass] = useState({ current: false, next: false, confirm: false });
  const [changingPassword, setChangingPassword] = useState(false);

  // Modals & Edit states
  const [editingBanner, setEditingBanner] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  const [showNewCategoryForm, setShowNewCategoryForm] = useState(false);
  const [newCategoryForm, setNewCategoryForm] = useState({
    name: '',
    tagline: '',
    description: '',
    image: '/assets/cat-rings.jpg',
  });
  const [editingProduct, setEditingProduct] = useState(null);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [isNewProductModalOpen, setIsNewProductModalOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingAction, setSavingAction] = useState(false);
  const [stockSavingIds, setStockSavingIds] = useState({});
  const [modalError, setModalError] = useState('');

  const [newCouponForm, setNewCouponForm] = useState({
    code: '',
    discount_type: 'flat',
    discount_value: '',
    min_order: '0',
    is_active: 1,
    expires_on: '',
    max_uses: '',
    is_hidden: 0,
  });

  const [newProductForm, setNewProductForm] = useState({
    name: '',
    subtitle: '',
    category: 'rings',
    price: '',
    originalPrice: '',
    discountPercent: 0,
    description: '',
    sizes: '6, 7, 8, 9, 10',
    purity: '18K Yellow Gold Polish / 925 Silver',
    images: [],
    isBestseller: true,
    isNew: true,
    stockQuantity: 40,
    weightKg: 0.15,
    lengthCm: 12,
    breadthCm: 10,
    heightCm: 5,
  });

  // Shiprocket Store Pickup Management
  const [pickupData, setPickupData] = useState({
    configured: false,
    activePickupLocation: '',
    source: 'env',
    envFallback: 'Primary',
    locations: [],
  });
  const [loadingPickups, setLoadingPickups] = useState(false);
  const [savingPickup, setSavingPickup] = useState(false);
  const [showAddPickupForm, setShowAddPickupForm] = useState(false);
  const [newPickupForm, setNewPickupForm] = useState({
    pickup_location: '',
    name: 'Bhargavi Bejagam',
    email: 'bhargavismol@gmail.com',
    phone: '9603563863',
    address: '',
    address_2: '',
    city: 'Hyderabad',
    state: 'Telangana',
    country: 'India',
    pin_code: '500074',
    setAsActive: true,
  });

  const clearAdminSession = useCallback((message = '') => {
    setAdminUser(null);
    if (message) setLoginError(message);
  }, []);

  const adminFetch = useCallback(
    async (url, options = {}) => {
      const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
      const headers = {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers || {}),
      };

      const res = await fetch(url, {
        cache: 'no-store',
        credentials: 'same-origin',
        ...options,
        headers,
      });

      if (res.status === 401 && !url.includes('/api/admin/login')) {
        showToast('Your sign-in expired. Please sign in again.');
        clearAdminSession('Your sign-in expired. Please sign in again.');
      }

      return res;
    },
    [clearAdminSession, showToast]
  );

  const safeFetch = useCallback(
    async (url, fallback) => {
      try {
        const res = await adminFetch(url, {});
        const data = await res.json().catch(() => null);
        if (!res.ok) return { ok: false, status: res.status, error: data?.error || 'Request failed', data: fallback };
        return { ok: true, status: res.status, data };
      } catch (err) {
        return { ok: false, status: 0, error: err.message || 'Network error', data: fallback };
      }
    },
    [adminFetch]
  );

  const fetchShiprocketPickups = useCallback(async () => {
    setLoadingPickups(true);
    try {
      const res = await adminFetch('/api/shiprocket/pickups', {});
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        setPickupData({
          configured: Boolean(data.configured),
          activePickupLocation: data.activePickupLocation || 'Primary',
          source: data.source || 'env',
          envFallback: data.envFallback || 'Primary',
          locations: Array.isArray(data.locations) ? data.locations : [],
        });
      }
    } catch {
      // Non-blocking fallback
    } finally {
      setLoadingPickups(false);
    }
  }, [adminFetch]);

  const fetchAllData = useCallback(async () => {
    setDbError('');
    try {
      const [
        healthRes,
        statsRes,
        bansRes,
        prodsRes,
        ordsRes,
        setsRes,
        catsRes,
        cpnsRes,
        revsRes,
        custRes,
      ] = await Promise.all([
        safeFetch('/api/health', null),
        safeFetch('/api/stats', null),
        safeFetch('/api/banners', null),
        safeFetch('/api/products', null),
        safeFetch('/api/orders', null),
        safeFetch('/api/settings', null),
        safeFetch('/api/categories', null),
        safeFetch('/api/coupons', null),
        safeFetch('/api/admin/reviews', null),
        safeFetch('/api/admin/customers', null),
      ]);

      const isLive = Boolean(healthRes.ok && healthRes.data?.ok);
      if (isLive) {
        setDbMode(healthRes.data.db || 'sqlite');
        if (statsRes.ok && statsRes.data?.totalProducts !== undefined) setStats(statsRes.data);
        if (bansRes.ok && Array.isArray(bansRes.data)) setBanners(bansRes.data);
        if (prodsRes.ok && Array.isArray(prodsRes.data)) setProducts(prodsRes.data);
        if (ordsRes.ok && Array.isArray(ordsRes.data)) setOrders(ordsRes.data);
        if (setsRes.ok && setsRes.data && typeof setsRes.data === 'object') {
          setSettings(setsRes.data);
        }
        if (catsRes.ok && Array.isArray(catsRes.data)) setCategories(catsRes.data);
        if (cpnsRes.ok && Array.isArray(cpnsRes.data)) setCoupons(cpnsRes.data);
        if (revsRes.ok && Array.isArray(revsRes.data)) setReviews(revsRes.data);
        if (custRes.ok && Array.isArray(custRes.data)) setCustomers(custRes.data);

        const failedAdminCall = [statsRes, ordsRes, revsRes, custRes].find((r) => !r.ok && r.status !== 401);
        if (failedAdminCall) {
          setDbError(`Some store details could not load: ${failedAdminCall.error}`);
        }
      } else {
        setDbMode('offline');
        setDbError(healthRes.data?.error || healthRes.error || 'Could not reach the store server.');
      }

      fetchShiprocketPickups();
    } catch (err) {
      console.error('Failed to load admin data:', err);
      setDbMode('offline');
      setDbError(err.message || 'Could not connect to the store server.');
    }
  }, [safeFetch, fetchShiprocketPickups]);

  useEffect(() => {
    try {
      window.localStorage.removeItem('smol_admin_token');
    } catch {
      // ignore
    }
    let active = true;
    const verifySession = async () => {
      try {
        const res = await fetch('/api/admin/me', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const data = await res.json().catch(() => null);
        if (!active) return;
        if (res.ok && data?.admin) {
          setAdminUser(data.admin);
          setAuthChecking(false);
          await fetchAllData();
        } else {
          clearAdminSession();
          setAuthChecking(false);
        }
      } catch {
        if (!active) return;
        setAuthChecking(false);
      }
    };
    verifySession();
    return () => {
      active = false;
    };
  }, [clearAdminSession, fetchAllData]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setAdminForgotSuccess('');
    setLoginLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.admin) {
        setLoginError(data.error || 'Invalid admin email or password');
        return;
      }
      setAdminUser(data.admin);
      setLoginForm({ email: '', password: '' });
      setShowAdminLoginPass(false);
      showToast('Signed in to SMOL Admin');
      await fetchAllData();
    } catch {
      setLoginError('Unable to reach sign-in server');
    } finally {
      setLoginLoading(false);
    }
  };

  const switchAdminAuthMode = (nextMode) => {
    setLoginError('');
    setAdminForgotSuccess('');
    setAdminForgotInfo('');
    if (nextMode === 'forgot') {
      setAdminForgotStep(1);
      setAdminForgotCode('');
      setAdminForgotNewPass('');
      setAdminForgotConfirmPass('');
      setShowAdminForgotNewPass(false);
      setShowAdminForgotConfirmPass(false);
      if (loginForm.email && !adminForgotEmail) {
        setAdminForgotEmail(loginForm.email);
      }
    }
    setAdminAuthMode(nextMode);
  };

  const handleAdminForgotStep1 = async (e) => {
    e.preventDefault();
    setLoginError('');
    setAdminForgotSuccess('');
    setAdminForgotInfo('');
    if (!adminForgotEmail.trim()) {
      setLoginError('Please enter your admin email address.');
      return;
    }
    setAdminForgotLoading(true);
    try {
      const res = await fetch('/api/admin/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: adminForgotEmail.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoginError(data.error || 'Could not start password reset.');
        return;
      }
      setAdminForgotEmail(data.email || adminForgotEmail.trim().toLowerCase());
      setAdminForgotInfo(
        data.message || 'If an admin account matches this email, a 6-digit reset code has been sent.'
      );
      setAdminForgotStep(2);
    } catch {
      setLoginError('Unable to reach server. Please try again.');
    } finally {
      setAdminForgotLoading(false);
    }
  };

  const handleAdminForgotStep2 = async (e) => {
    e.preventDefault();
    setLoginError('');
    if (!/^\d{6}$/.test(adminForgotCode.trim())) {
      setLoginError('Please enter the 6-digit reset code.');
      return;
    }
    if (adminForgotNewPass.length < 8) {
      setLoginError('New admin password must be at least 8 characters long.');
      return;
    }
    if (adminForgotNewPass !== adminForgotConfirmPass) {
      setLoginError('Passwords do not match.');
      return;
    }
    setAdminForgotLoading(true);
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: adminForgotEmail.trim(),
          code: adminForgotCode.trim(),
          newPassword: adminForgotNewPass,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoginError(data.error || 'Invalid or expired reset code');
        return;
      }
      setLoginForm({ email: adminForgotEmail.trim(), password: '' });
      setAdminAuthMode('login');
      setAdminForgotStep(1);
      setAdminForgotCode('');
      setAdminForgotNewPass('');
      setAdminForgotConfirmPass('');
      setAdminForgotSuccess('Password updated! Please sign in with your new password.');
      showToast('Admin password updated!');
    } catch {
      setLoginError('Unable to reach server. Please try again.');
    } finally {
      setAdminForgotLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    try {
      await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // ignore
    }
    clearAdminSession('');
    showToast('Signed out of Admin');
  };

  const handleChangeAdminPassword = async (e) => {
    e.preventDefault();
    if (passwordForm.newPassword.length < 8) {
      showToast('New password must be at least 8 characters');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      showToast('New passwords do not match');
      return;
    }
    setChangingPassword(true);
    try {
      const res = await adminFetch('/api/admin/password', {
        method: 'PUT',
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update password');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Admin password updated successfully!');
    } catch (err) {
      showToast(err.message || 'Could not update password');
    } finally {
      setChangingPassword(false);
    }
  };

  // Shared single-file uploader returning media URL
  const uploadFileToServer = async (file) => {
    const formData = new FormData();
    formData.append('image', file);
    const res = await adminFetch('/api/upload', {
      method: 'POST',
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || `Upload failed (${res.status})`);
    }
    return data.url;
  };

  // File Upload Helper (Images & Videos)
  const handleFileUpload = async (e, onUrlReady) => {
    e.stopPropagation();
    const inputEl = e.currentTarget;
    const file = inputEl?.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    setModalError('');
    try {
      const url = await uploadFileToServer(file);
      onUrlReady(url);
      showToast('Uploaded! Click Save to apply.');
    } catch (err) {
      const msg = err.message || 'Error uploading file';
      setModalError(msg);
      showToast(msg);
    } finally {
      setUploadingImage(false);
      if (inputEl) inputEl.value = '';
    }
  };

  // Multi-image uploader helper for Products
  const handleProductImagesUpload = async (e, onAppendUrls) => {
    e.stopPropagation();
    const inputEl = e.currentTarget;
    const files = Array.from(inputEl?.files || []);
    if (files.length === 0) return;

    setUploadingImage(true);
    setModalError('');
    try {
      const uploadedUrls = [];
      for (const file of files) {
        const url = await uploadFileToServer(file);
        uploadedUrls.push(url);
      }
      onAppendUrls(uploadedUrls);
      showToast(`${uploadedUrls.length} image(s) uploaded! Click Save to apply.`);
    } catch (err) {
      const msg = err.message || 'Error uploading image';
      setModalError(msg);
      showToast(msg);
    } finally {
      setUploadingImage(false);
      if (inputEl) inputEl.value = '';
    }
  };

  // Banner CRUD
  const handleSaveBanner = async (banner) => {
    setSavingAction(true);
    setModalError('');
    try {
      if (!String(banner.image || '').trim()) {
        throw new Error('Please upload or enter a Banner Image / Video URL before saving.');
      }
      const res = await adminFetch(`/api/banners/${banner.id}`, {
        method: 'PUT',
        body: JSON.stringify(banner),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Save failed');
      showToast('Banner saved!');
      setEditingBanner(null);
      await fetchAllData();
      await refreshData();
    } catch (err) {
      const msg = err.message || 'Error saving banner';
      setModalError(msg);
      showToast(msg);
    } finally {
      setSavingAction(false);
    }
  };

  const handleToggleBannerActive = async (banner) => {
    const nextActive = banner.is_active ? 0 : 1;
    try {
      const res = await adminFetch(`/api/banners/${banner.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: nextActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Update failed');
      showToast(nextActive ? 'Banner is now Live' : 'Banner hidden from storefront');
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error updating visibility');
    }
  };

  const handleAddBanner = async (type = 'hero') => {
    const templates = {
      hero: {
        type: 'hero',
        title: 'New Luxury Collection',
        subtitle: 'Crafted 18K gold pieces for everyday elegance.',
        cta: 'Shop Now',
        image: '/assets/banner-hero-retina.jpg',
        target_category: 'rings',
        badge: 'New Edit',
      },
      new_arrivals: {
        type: 'new_arrivals',
        title: 'New Arrival Edit',
        subtitle: '',
        cta: 'Shop Now',
        image: '/assets/products/classic-solitaire.jpg',
        target_category: 'rings',
        badge: '',
      },
      spotlight: {
        type: 'spotlight',
        title: 'New Spotlight Collection',
        subtitle: 'Curated Edit',
        cta: 'Shop Now',
        image: '/assets/products/ad-solitaires.jpg',
        target_category: 'rings',
        badge: '',
      },
      favorite_designs: {
        type: 'favorite_designs',
        title: 'Featured Design',
        subtitle: 'Handcrafted everyday sparkle',
        cta: 'Shop Now',
        image: '/assets/products/classic-solitaire.jpg',
        target_category: products[0]?.id ? `product:${products[0].id}` : 'rings',
        badge: 'SMOL',
      },
    };
    const tpl = templates[type] || templates.hero;
    const sameTypeCount = banners.filter((b) => b.type === tpl.type).length;
    setSavingAction(true);
    setModalError('');
    try {
      const res = await adminFetch('/api/banners', {
        method: 'POST',
        body: JSON.stringify({
          ...tpl,
          sort_order: sameTypeCount + 1,
          is_active: 1,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Create failed');
      showToast(`${BANNER_TYPE_LABELS[tpl.type] || 'Banner'} added! Customize details below.`);
      await fetchAllData();
      await refreshData();
      setEditingBanner(data);
    } catch (err) {
      showToast(err.message || 'Error creating banner');
    } finally {
      setSavingAction(false);
    }
  };

  const handleDeleteBanner = async (id) => {
    if (!window.confirm('Delete this banner slide?')) return;
    try {
      const res = await adminFetch(`/api/banners/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      showToast('Banner deleted');
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error deleting banner');
    }
  };

  // Category CRUD
  const handleSaveCategory = async (cat) => {
    setSavingAction(true);
    setModalError('');
    try {
      const res = await adminFetch(`/api/categories/${cat.id}`, {
        method: 'PUT',
        body: JSON.stringify(cat),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Save failed');
      showToast('Category saved!');
      setEditingCategory(null);
      await fetchAllData();
      await refreshData();
    } catch (err) {
      const msg = err.message || 'Error updating category';
      setModalError(msg);
      showToast(msg);
    } finally {
      setSavingAction(false);
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    setSavingAction(true);
    try {
      const res = await adminFetch('/api/categories', {
        method: 'POST',
        body: JSON.stringify(newCategoryForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Create failed');
      showToast(`Category "${data.name}" created!`);
      setNewCategoryForm({ name: '', tagline: '', description: '', image: '/assets/cat-rings.jpg' });
      setShowNewCategoryForm(false);
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error creating category');
    } finally {
      setSavingAction(false);
    }
  };

  const handleDeleteCategory = async (id) => {
    if (!window.confirm('Delete this category?')) return;
    try {
      const res = await adminFetch(`/api/categories/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      showToast('Category deleted');
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error deleting category');
    }
  };

  // Product CRUD
  const handleSaveProduct = async (product) => {
    setSavingAction(true);
    setModalError('');
    try {
      const price = parseFloat(product.price);
      if (!Number.isFinite(price) || price <= 0) {
        throw new Error('Selling price must be greater than ₹0.');
      }
      const rawOrig = product.originalPrice ?? product.original_price;
      const orig = parseFloat(rawOrig || price);
      const discountPercent = orig > price ? Math.round(((orig - price) / orig) * 100) : 0;
      const sizesArr =
        typeof product.sizesInput === 'string'
          ? product.sizesInput.split(',').map((s) => s.trim()).filter(Boolean)
          : Array.isArray(product.sizes)
          ? product.sizes
          : [];
      const cleanImages = Array.isArray(product.images) ? product.images.filter(Boolean) : [];

      const res = await adminFetch(`/api/products/${product.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...product,
          price,
          originalPrice: orig,
          discountPercent,
          sizes: sizesArr,
          images: cleanImages,
          weightKg: parseFloat(product.weightKg ?? product.weight_kg ?? 0.15),
          lengthCm: parseFloat(product.lengthCm ?? product.length_cm ?? 12),
          breadthCm: parseFloat(product.breadthCm ?? product.breadth_cm ?? 10),
          heightCm: parseFloat(product.heightCm ?? product.height_cm ?? 5),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Save failed');
      showToast('Product saved!');
      setEditingProduct(null);
      await fetchAllData();
      await refreshData();
    } catch (err) {
      const msg = err.message || 'Error updating product';
      setModalError(msg);
      showToast(msg);
    } finally {
      setSavingAction(false);
    }
  };

  const handleAdjustProductStock = async (product, delta) => {
    const current = Math.max(0, Number(product.stockQuantity ?? 0));
    const nextStock = Math.max(0, current + delta);
    if (nextStock === current || stockSavingIds[product.id]) return;

    const applyStockToList = (list, targetStock) =>
      list.map((p) =>
        p.id === product.id ? { ...p, stockQuantity: targetStock, stock_quantity: targetStock } : p
      );

    setStockSavingIds((prev) => ({ ...prev, [product.id]: true }));
    setProducts((prev) => {
      const updated = applyStockToList(prev, nextStock);
      setStats((s) => ({
        ...s,
        lowStockCount: updated.filter((item) => Number(item.stockQuantity ?? 0) <= 20).length,
      }));
      return updated;
    });

    try {
      const res = await adminFetch(`/api/products/${product.id}`, {
        method: 'PUT',
        body: JSON.stringify({ stockQuantity: nextStock }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update stock');

      const confirmedStock = Math.max(0, Number(data.stock_quantity ?? nextStock));
      setProducts((prev) => {
        const synced = applyStockToList(prev, confirmedStock);
        setStats((s) => ({
          ...s,
          lowStockCount: synced.filter((item) => Number(item.stockQuantity ?? 0) <= 20).length,
        }));
        return synced;
      });
      showToast(`${product.name}: Stock updated to ${confirmedStock}`);
      await refreshData();
    } catch (err) {
      setProducts((prev) => {
        const reverted = applyStockToList(prev, current);
        setStats((s) => ({
          ...s,
          lowStockCount: reverted.filter((item) => Number(item.stockQuantity ?? 0) <= 20).length,
        }));
        return reverted;
      });
      showToast(err.message || 'Error updating stock');
    } finally {
      setStockSavingIds((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
    }
  };

  // Coupons CRUD
  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    try {
      const res = await adminFetch('/api/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: newCouponForm.code.trim().toUpperCase(),
          discount_type: newCouponForm.discount_type,
          discount_value: parseFloat(newCouponForm.discount_value),
          min_order: parseFloat(newCouponForm.min_order || 0),
          is_active: newCouponForm.is_active,
          is_hidden: newCouponForm.is_hidden ? 1 : 0,
          expires_at: couponInputToDate(newCouponForm.expires_on),
          max_uses: newCouponForm.max_uses,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Create failed');
      showToast(`Coupon ${data.code} created!`);
      setNewCouponForm({
        code: '',
        discount_type: 'flat',
        discount_value: '',
        min_order: '0',
        is_active: 1,
        expires_on: '',
        max_uses: '',
        is_hidden: 0,
      });
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error creating coupon');
    }
  };

  const handleSaveCoupon = async (coupon) => {
    try {
      const res = await adminFetch(`/api/coupons/${coupon.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          code: coupon.code,
          discount_type: coupon.discount_type,
          discount_value: coupon.discount_value,
          min_order: coupon.min_order,
          is_active: coupon.is_active,
          is_hidden: coupon.is_hidden ? 1 : 0,
          max_uses: coupon.max_uses ?? '',
          expires_at:
            coupon.expires_on !== undefined
              ? couponInputToDate(coupon.expires_on)
              : coupon.expires_at || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Update failed');
      showToast('Coupon updated!');
      setEditingCoupon(null);
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error updating coupon');
    }
  };

  const handleDeleteCoupon = async (id) => {
    if (!window.confirm('Delete this coupon?')) return;
    try {
      const res = await adminFetch(`/api/coupons/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      showToast('Coupon deleted');
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error deleting coupon');
    }
  };

  // Shiprocket Pickup Location handlers
  const handleSetActivePickup = async (pickupLocation) => {
    setSavingPickup(true);
    try {
      const res = await adminFetch('/api/shiprocket/pickups/active', {
        method: 'PUT',
        body: JSON.stringify({ pickup_location: pickupLocation }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update pickup location');
      showToast(`Active Shiprocket pickup set to "${pickupLocation}"`);
      await fetchShiprocketPickups();
    } catch (err) {
      showToast(err.message || 'Error setting pickup location');
    } finally {
      setSavingPickup(false);
    }
  };

  const handleAddPickup = async (e) => {
    e.preventDefault();
    setSavingPickup(true);
    try {
      const res = await adminFetch('/api/shiprocket/pickups', {
        method: 'POST',
        body: JSON.stringify(newPickupForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to add pickup address');
      showToast(`Pickup address "${newPickupForm.pickup_location}" added to Shiprocket!`);
      setNewPickupForm({
        pickup_location: '',
        name: 'Bhargavi Bejagam',
        email: 'bhargavismol@gmail.com',
        phone: '9603563863',
        address: '',
        address_2: '',
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'India',
        pin_code: '500074',
        setAsActive: true,
      });
      setShowAddPickupForm(false);
      await fetchShiprocketPickups();
    } catch (err) {
      showToast(err.message || 'Could not add Shiprocket pickup address');
    } finally {
      setSavingPickup(false);
    }
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    setSavingAction(true);
    setModalError('');
    try {
      const price = parseFloat(newProductForm.price);
      if (!Number.isFinite(price) || price <= 0) {
        throw new Error('Selling price must be greater than ₹0.');
      }
      const orig = parseFloat(newProductForm.originalPrice || price * 1.25);
      const disc = Math.round(((orig - price) / orig) * 100);
      const sizesArr = newProductForm.sizes
        ? newProductForm.sizes.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
      const imagesArr =
        Array.isArray(newProductForm.images) && newProductForm.images.length > 0
          ? newProductForm.images
          : typeof newProductForm.images === 'string' && newProductForm.images
          ? [newProductForm.images]
          : ['/assets/products/classic-solitaire.jpg'];

      const res = await adminFetch('/api/products', {
        method: 'POST',
        body: JSON.stringify({
          ...newProductForm,
          price,
          originalPrice: orig,
          discountPercent: disc > 0 ? disc : 0,
          sizes: sizesArr,
          images: imagesArr,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Create failed');
      showToast('Product added!');
      setIsNewProductModalOpen(false);
      setNewProductForm({
        name: '',
        subtitle: '',
        category: 'rings',
        price: '',
        originalPrice: '',
        discountPercent: 0,
        description: '',
        sizes: '6, 7, 8, 9, 10',
        purity: '18K Yellow Gold Polish / 925 Silver',
        images: [],
        isBestseller: true,
        isNew: true,
        stockQuantity: 40,
        weightKg: 0.15,
        lengthCm: 12,
        breadthCm: 10,
        heightCm: 5,
      });
      await fetchAllData();
      await refreshData();
    } catch (err) {
      const msg = err.message || 'Error adding product';
      setModalError(msg);
      showToast(msg);
    } finally {
      setSavingAction(false);
    }
  };

  const handleDeleteProduct = async (id) => {
    if (!window.confirm('Are you sure you want to delete this jewellery product?')) return;
    try {
      const res = await adminFetch(`/api/products/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      showToast('Product removed');
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error deleting product');
    }
  };

  // Order Status
  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    try {
      const res = await adminFetch(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Update failed');
      showToast(`Order #${orderId} updated to ${newStatus}`);
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error updating order status');
    }
  };

  // Reviews Moderation
  const handleToggleReviewApproval = async (review) => {
    const nextApproved = Number(review.is_approved) === 1 ? 0 : 1;
    try {
      const res = await adminFetch(`/api/admin/reviews/${review.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_approved: nextApproved }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Update failed');
      showToast(nextApproved ? 'Review published to store' : 'Review hidden from store');
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error moderating review');
    }
  };

  const handleDeleteReview = async (id) => {
    if (!window.confirm('Permanently delete this customer review?')) return;
    try {
      const res = await adminFetch(`/api/admin/reviews/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      showToast('Review deleted');
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error deleting review');
    }
  };

  // Save Any Settings Group (Headings, Trust Bar, Footer, Splash, Rules)
  const handleSaveSettings = async (e) => {
    if (e) e.preventDefault();
    try {
      const res = await adminFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Save failed');
      showToast('Changes saved!');
      await fetchAllData();
      await refreshData();
    } catch (err) {
      showToast(err.message || 'Error saving settings');
    }
  };

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'banners', label: 'Banners', icon: ImageIcon, count: banners.length },
    { id: 'headings', label: 'Headings & Copy', icon: Type },
    { id: 'categories', label: 'Categories', icon: Layers, count: categories.length },
    { id: 'products', label: 'Products & Stock', icon: Package, count: products.length },
    { id: 'coupons', label: 'Coupons', icon: Tag, count: coupons.length },
    { id: 'orders', label: 'Orders', icon: ShoppingBag, count: orders.length },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare, count: reviews.length },
    { id: 'customers', label: 'Customers', icon: Users, count: customers.length },
    { id: 'settings', label: 'Store Rules', icon: Settings },
  ];

  const inputClass =
    'w-full bg-butter/35 border border-warm-cream rounded-xl p-2.5 text-xs text-stone-charcoal outline-none focus:border-burgundy focus:bg-white transition';

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-6">
        <div className="bg-white border border-warm-cream rounded-3xl p-8 text-center shadow-soft space-y-3 max-w-sm w-full">
          <SmolLogo size="md" className="mx-auto" />
          <p className="text-xs text-rustic">Checking sign-in...</p>
        </div>
      </div>
    );
  }

  if (!adminUser) {
    return (
      <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-3xl border border-warm-cream p-6 sm:p-8 shadow-soft space-y-6">
          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <SmolLogo size="md" onClick={() => setCurrentView('home')} />
            </div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest bg-burgundy/10 text-burgundy px-3 py-1 rounded-full">
              <Lock className="w-3 h-3" />
              Secure Admin Access
            </span>
            <h1 className="font-serif text-2xl text-stone-charcoal pt-1">
              {adminAuthMode === 'login' ? 'Store Owner Sign In' : 'Reset Admin Password'}
            </h1>
            <p className="text-xs text-rustic">
              {adminAuthMode === 'login'
                ? 'Sign in to manage banners, products, orders, and reviews.'
                : 'Enter your admin email address to receive a 6-digit verification code.'}
            </p>
          </div>

          {loginError && (
            <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          {adminForgotSuccess && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{adminForgotSuccess}</span>
            </div>
          )}

          {adminAuthMode === 'login' ? (
            <form onSubmit={handleAdminLogin} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Admin Email</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="Enter admin email"
                  value={loginForm.email}
                  onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-stone-charcoal">Password</label>
                  <button
                    type="button"
                    onClick={() => switchAdminAuthMode('forgot')}
                    className="text-[11px] font-semibold text-burgundy hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showAdminLoginPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Enter admin password"
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    className={`${inputClass} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminLoginPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-rustic hover:text-burgundy"
                    aria-label={showAdminLoginPass ? 'Hide password' : 'Show password'}
                  >
                    {showAdminLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loginLoading}
                className="w-full py-3 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold text-xs shadow-md transition disabled:opacity-60"
              >
                {loginLoading ? 'Signing in...' : 'Sign In to Admin Panel'}
              </button>
            </form>
          ) : (
            <div className="space-y-4 text-xs">
              <button
                type="button"
                onClick={() => switchAdminAuthMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rustic hover:text-burgundy"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>

              {adminForgotStep === 1 ? (
                <form onSubmit={handleAdminForgotStep1} className="space-y-4">
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Admin Email</label>
                    <input
                      type="email"
                      required
                      placeholder="Enter your admin email"
                      value={adminForgotEmail}
                      onChange={(e) => setAdminForgotEmail(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={adminForgotLoading}
                    className="w-full py-3 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold text-xs shadow-md transition disabled:opacity-60"
                  >
                    {adminForgotLoading ? 'Sending Code...' : 'Send Reset Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAdminForgotStep2} className="space-y-3.5">
                  {adminForgotInfo && (
                    <div className="p-3 rounded-2xl bg-butter border border-warm-cream text-xs text-stone-charcoal">
                      {adminForgotInfo}
                    </div>
                  )}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-stone-charcoal">Admin Email</label>
                      <button
                        type="button"
                        onClick={() => {
                          setAdminForgotStep(1);
                          setLoginError('');
                        }}
                        className="text-[11px] font-semibold text-burgundy hover:underline"
                      >
                        Change email
                      </button>
                    </div>
                    <input
                      type="email"
                      readOnly
                      value={adminForgotEmail}
                      className={`${inputClass} opacity-75 cursor-not-allowed`}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">6-Digit Reset Code</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      placeholder="Enter 6-digit code"
                      value={adminForgotCode}
                      onChange={(e) => setAdminForgotCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className={`${inputClass} tracking-[0.2em] font-mono`}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">New Password (min 8 chars)</label>
                    <div className="relative">
                      <input
                        type={showAdminForgotNewPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        placeholder="Enter new password"
                        value={adminForgotNewPass}
                        onChange={(e) => setAdminForgotNewPass(e.target.value)}
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminForgotNewPass((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-rustic hover:text-burgundy"
                        aria-label={showAdminForgotNewPass ? 'Hide password' : 'Show password'}
                      >
                        {showAdminForgotNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Confirm New Password</label>
                    <div className="relative">
                      <input
                        type={showAdminForgotConfirmPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        placeholder="Re-enter new password"
                        value={adminForgotConfirmPass}
                        onChange={(e) => setAdminForgotConfirmPass(e.target.value)}
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminForgotConfirmPass((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-rustic hover:text-burgundy"
                        aria-label={showAdminForgotConfirmPass ? 'Hide password' : 'Show password'}
                      >
                        {showAdminForgotConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={adminForgotLoading}
                    className="w-full py-3 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold text-xs shadow-md transition disabled:opacity-60"
                  >
                    {adminForgotLoading ? 'Updating...' : 'Save New Password'}
                  </button>
                </form>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setCurrentView('home')}
            className="w-full py-2.5 rounded-full border border-warm-cream text-xs font-semibold text-rustic hover:bg-butter transition"
          >
            Back to Storefront
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-stone-charcoal font-sans flex">
      {/* LEFT SIDEBAR (Desktop Sticky + Mobile Drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-warm-cream flex flex-col justify-between transition-transform duration-200 overflow-y-auto lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 ${
          isSidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div>
          {/* Brand & Live DB Status */}
          <div className="p-5 border-b border-warm-cream space-y-3">
            <div className="flex items-center justify-between">
              <SmolLogo size="sm" onClick={() => setCurrentView('home')} />
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="lg:hidden p-1 rounded-lg text-rustic hover:bg-butter"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider bg-burgundy/10 text-burgundy px-2 py-0.5 rounded-full">
                Admin Panel
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  dbMode === 'offline'
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : 'bg-green-50 text-green-700 border border-green-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    dbMode === 'offline' ? 'bg-amber-500' : 'bg-green-500 animate-pulse'
                  }`}
                />
                {dbMode === 'offline' ? 'Offline' : 'Online'}
              </span>
            </div>
          </div>

          {/* Sitemap Navigation */}
          <nav className="p-3 space-y-1">
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                    isActive
                      ? 'bg-burgundy text-white shadow-xs'
                      : 'text-stone-charcoal/80 hover:bg-butter/70 hover:text-burgundy'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </span>
                  {tab.count !== undefined && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        isActive ? 'bg-white/20 text-white' : 'bg-butter text-rustic'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sidebar Actions */}
        <div className="p-4 border-t border-warm-cream space-y-2">
          <div className="px-2 py-1 text-[11px] text-rustic truncate">
            Signed in as <strong className="text-stone-charcoal">{adminUser.email}</strong>
          </div>
          <button
            onClick={() => setCurrentView('home')}
            className="w-full py-2.5 px-3 rounded-xl bg-butter hover:bg-warm-cream text-stone-charcoal text-xs font-bold flex items-center justify-center gap-1.5 transition"
          >
            <ExternalLink className="w-3.5 h-3.5 text-burgundy" />
            <span>View Live Store</span>
          </button>
          <button
            onClick={handleAdminLogout}
            className="w-full py-2 px-3 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Backdrop */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      {/* MAIN WORKSPACE */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-warm-cream px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="p-1.5 rounded-xl bg-butter/60 text-stone-charcoal"
              aria-label="Open admin menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-serif text-lg text-stone-charcoal capitalize">
              {navItems.find((n) => n.id === activeTab)?.label}
            </span>
          </div>
          <button
            onClick={() => setCurrentView('home')}
            className="px-3 py-1.5 rounded-full bg-butter text-xs font-semibold text-burgundy"
          >
            Live Store
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto pb-24">
          {(dbMode === 'offline' || dbError) && (
            <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Connection Notice</p>
                  <p>{dbError || 'Could not reach the store server. Please check your connection and try again.'}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => fetchAllData()}
                className="px-4 py-1.5 rounded-full bg-red-700 text-white font-bold text-[11px] hover:bg-red-800 shrink-0 self-start sm:self-center"
              >
                Try Again
              </button>
            </div>
          )}

          {/* ============================================================== */}
          {/* 1. DASHBOARD */}
          {/* ============================================================== */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-normal text-stone-charcoal">
                  Store Overview
                </h1>
                <p className="text-xs text-rustic mt-0.5">
                  Manage every banner, heading, category, product, and order in one organized workspace.
                </p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl p-5 border border-warm-cream/80 shadow-soft">
                  <span className="text-xs text-rustic block">Total Revenue</span>
                  <span className="font-serif text-2xl sm:text-3xl text-stone-charcoal mt-1 block">
                    ₹{stats.totalRevenue?.toLocaleString('en-IN') || 0}
                  </span>
                  <span className="text-[11px] text-green-700 font-semibold flex items-center gap-1 mt-2">
                    <TrendingUp className="w-3 h-3" /> Live Tracking
                  </span>
                </div>
                <div className="bg-white rounded-2xl p-5 border border-warm-cream/80 shadow-soft">
                  <span className="text-xs text-rustic block">Orders</span>
                  <span className="font-serif text-2xl sm:text-3xl text-stone-charcoal mt-1 block">
                    {stats.totalOrders || 0}
                  </span>
                  <span className="text-[11px] text-rustic mt-2 block">Customer checkouts</span>
                </div>
                <div className="bg-white rounded-2xl p-5 border border-warm-cream/80 shadow-soft">
                  <span className="text-xs text-rustic block">Products</span>
                  <span className="font-serif text-2xl sm:text-3xl text-stone-charcoal mt-1 block">
                    {stats.totalProducts || 0}
                  </span>
                  <span className="text-[11px] text-rustic mt-2 block">Across {categories.length} categories</span>
                </div>
                <div className="bg-white rounded-2xl p-5 border border-warm-cream/80 shadow-soft">
                  <span className="text-xs text-rustic block">Low Stock</span>
                  <span className="font-serif text-2xl sm:text-3xl text-burgundy mt-1 block">
                    {stats.lowStockCount || 0}
                  </span>
                  <span className="text-[11px] text-burgundy flex items-center gap-1 mt-2">
                    <AlertCircle className="w-3 h-3" /> ≤ 20 units
                  </span>
                </div>
              </div>

              {/* Quick Jump Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <button
                  onClick={() => setActiveTab('banners')}
                  className="bg-white p-5 rounded-2xl border border-warm-cream text-left hover:border-burgundy transition space-y-1.5"
                >
                  <ImageIcon className="w-5 h-5 text-burgundy" />
                  <h3 className="font-serif text-lg text-stone-charcoal">Organize Banners</h3>
                  <p className="text-xs text-rustic">Edit Hero, Footer Split, Category &amp; Spotlight banners.</p>
                </button>
                <button
                  onClick={() => setActiveTab('headings')}
                  className="bg-white p-5 rounded-2xl border border-warm-cream text-left hover:border-burgundy transition space-y-1.5"
                >
                  <Type className="w-5 h-5 text-burgundy" />
                  <h3 className="font-serif text-lg text-stone-charcoal">Edit Headings &amp; Copy</h3>
                  <p className="text-xs text-rustic">Update every section heading, Trust Bar &amp; Footer text.</p>
                </button>
                <button
                  onClick={() => setActiveTab('products')}
                  className="bg-white p-5 rounded-2xl border border-warm-cream text-left hover:border-burgundy transition space-y-1.5"
                >
                  <Package className="w-5 h-5 text-burgundy" />
                  <h3 className="font-serif text-lg text-stone-charcoal">Manage Inventory</h3>
                  <p className="text-xs text-rustic">Add new jewellery, upload photos &amp; adjust prices.</p>
                </button>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 2. BANNERS (Organized Top → Bottom by Exact Website Section)   */}
          {/* ============================================================== */}
          {activeTab === 'banners' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-normal text-stone-charcoal">
                  Website Banners (Top to Bottom)
                </h1>
                <p className="text-xs text-rustic mt-0.5">
                  Arranged in the exact order shown on your website — pick a section or scroll down to edit images, text, or add new slides.
                </p>
              </div>

              {/* Jump to Section Pill Bar */}
              <div className="flex flex-wrap gap-2 bg-white p-3 rounded-2xl border border-warm-cream/80 shadow-xs">
                <button
                  type="button"
                  onClick={() => setBannerFilter('all')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                    bannerFilter === 'all'
                      ? 'bg-burgundy text-white shadow-xs'
                      : 'bg-butter/50 text-stone-charcoal hover:bg-butter'
                  }`}
                >
                  All Sections ({banners.length})
                </button>
                {BANNER_SECTIONS.map((sec) => {
                  const count = banners.filter((b) => b.type === sec.id).length;
                  const active = bannerFilter === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setBannerFilter(sec.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                        active
                          ? 'bg-burgundy text-white shadow-xs'
                          : 'bg-butter/50 text-stone-charcoal hover:bg-butter'
                      }`}
                    >
                      {sec.shortLabel} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Grouped Website Section Boxes */}
              <div className="space-y-6">
                {BANNER_SECTIONS.filter((sec) => bannerFilter === 'all' || bannerFilter === sec.id).map((sec) => {
                  const sectionBanners = banners
                    .filter((b) => b.type === sec.id)
                    .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
                  const liveCount = sectionBanners.filter((b) => b.is_active).length;

                  return (
                    <section
                      key={sec.id}
                      className="rounded-3xl border border-warm-cream/90 p-5 sm:p-6 space-y-4 bg-white/75 shadow-soft"
                    >
                      {/* Section Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-warm-cream/80">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider bg-burgundy text-white px-2.5 py-0.5 rounded-full">
                              Section {sec.step}
                            </span>
                            <h2 className="font-serif text-lg sm:text-xl text-stone-charcoal">
                              {sec.label}
                            </h2>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-butter text-rustic">
                              {liveCount} Live / {sectionBanners.length} Total
                            </span>
                          </div>
                          <p className="text-xs text-rustic">{sec.description}</p>
                        </div>

                        {sec.canAdd && (
                          <button
                            type="button"
                            disabled={savingAction}
                            onClick={() => handleAddBanner(sec.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-burgundy hover:bg-burgundy-hover text-white text-xs font-semibold shadow-sm transition shrink-0 self-start sm:self-center disabled:opacity-60"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{sec.addLabel}</span>
                          </button>
                        )}
                      </div>

                      {sectionBanners.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-warm-cream bg-butter/20 p-6 text-center text-xs text-rustic">
                          No slides in this section yet.
                        </div>
                      ) : (
                        <div className={`grid grid-cols-1 ${sec.gridCols} gap-4`}>
                          {sectionBanners.map((banner, idx) => {
                            const canDelete =
                              sec.canAdd &&
                              sectionBanners.length > (sec.minKeep || 1) &&
                              (banner.type !== 'new_arrivals' ||
                                !['banner-new-arrivals', 'banner-new-arrivals-2', 'banner-new-arrivals-3'].includes(
                                  banner.id
                                ));

                            const slotBadge =
                              banner.type === 'new_arrivals'
                                ? idx === 0
                                  ? '#1 Left Tall Card'
                                  : idx === 1
                                    ? '#2 Top-Right Card'
                                    : idx === 2
                                      ? '#3 Bottom-Right Card'
                                      : `Extra Card #${idx + 1}`
                                : `Order #${banner.sort_order ?? idx + 1}`;

                            const favTargetLabel = (() => {
                              if (banner.type !== 'favorite_designs') return null;
                              const rawTarget = String(banner.target_category || '');
                              if (rawTarget.startsWith('product:')) {
                                const prodId = rawTarget.slice(8);
                                const prod = products.find((p) => p.id === prodId);
                                return prod ? `Product: ${prod.name}` : `Product: ${prodId}`;
                              }
                              const cat = categories.find((c) => c.id === rawTarget);
                              return `Category: ${cat?.name || rawTarget || 'Rings'}`;
                            })();

                            return (
                              <div
                                key={banner.id}
                                className="bg-white rounded-2xl p-4 border border-warm-cream/80 shadow-xs space-y-3 flex flex-col justify-between"
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-butter text-burgundy">
                                      {slotBadge}
                                    </span>
                                    <span
                                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                        banner.is_active
                                          ? 'bg-green-100 text-green-700'
                                          : 'bg-gray-100 text-gray-500'
                                      }`}
                                    >
                                      {banner.is_active ? 'Live' : 'Hidden'}
                                    </span>
                                  </div>

                                  <div
                                    className={`${sec.aspectClass} rounded-xl overflow-hidden bg-butter/40 border border-warm-cream/60 relative group`}
                                  >
                                    {banner.image?.match(/\.(mp4|webm)($|\?)/i) ? (
                                      <video
                                        src={banner.image}
                                        autoPlay
                                        muted
                                        loop
                                        playsInline
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <img
                                        src={banner.image}
                                        alt={banner.title}
                                        className="w-full h-full object-cover"
                                      />
                                    )}
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setModalError('');
                                          setEditingBanner(banner);
                                        }}
                                        className="px-4 py-2 rounded-full bg-white text-burgundy text-xs font-bold shadow-md"
                                      >
                                        Edit Image &amp; Text
                                      </button>
                                    </div>
                                  </div>

                                  <div className="mt-2.5 space-y-0.5">
                                    {banner.badge && (
                                      <span className="text-[10px] uppercase tracking-widest text-rustic block">
                                        {banner.badge}
                                      </span>
                                    )}
                                    <h4 className="font-serif text-base text-stone-charcoal line-clamp-1">
                                      {banner.title}
                                    </h4>
                                    {banner.subtitle && (
                                      <p className="text-xs text-rustic line-clamp-1">{banner.subtitle}</p>
                                    )}
                                    {favTargetLabel && (
                                      <span className="inline-block mt-1 text-[10px] font-semibold text-burgundy bg-burgundy/8 px-2 py-0.5 rounded-full">
                                        Links to → {favTargetLabel}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setModalError('');
                                      setEditingBanner(banner);
                                    }}
                                    className="flex-1 py-2 rounded-xl border border-warm-cream bg-butter/40 hover:bg-butter text-xs font-bold text-stone-charcoal flex items-center justify-center gap-1.5 transition"
                                  >
                                    <Edit className="w-3.5 h-3.5 text-burgundy" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleBannerActive(banner)}
                                    className="p-2 rounded-xl border border-warm-cream text-rustic hover:text-burgundy hover:bg-butter transition"
                                    title={banner.is_active ? 'Hide from storefront' : 'Show on storefront'}
                                  >
                                    {banner.is_active ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                  </button>
                                  {canDelete && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteBanner(banner.id)}
                                      className="p-2 rounded-xl border border-warm-cream text-rustic hover:text-red-700 hover:bg-red-50 transition"
                                      title="Delete slide"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 3. HEADINGS, PROMISE, STORY, TRUST BAR & FOOTER COPY */}
          {/* ============================================================== */}
          {activeTab === 'headings' && (
            <form onSubmit={handleSaveSettings} className="space-y-6 max-w-3xl">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h1 className="font-serif text-2xl sm:text-3xl font-normal text-stone-charcoal">
                    Website Headings &amp; Copy
                  </h1>
                  <p className="text-xs text-rustic">
                    Wrap words in *asterisks* (e.g. Curated *Categories*) to make them italic burgundy serif.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={uploadingImage || savingAction}
                  className="px-5 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white text-xs font-bold shadow-sm transition shrink-0 disabled:opacity-60"
                >
                  Save
                </button>
              </div>

              {/* Homepage Section Headings */}
              <div className="bg-white rounded-3xl p-6 border border-warm-cream space-y-4">
                <h3 className="font-serif text-lg text-stone-charcoal border-b border-warm-cream pb-2">
                  Homepage Section Headings
                </h3>

                {[
                  { prefix: 'categories', label: 'Section 1: Categories', hasEyebrow: true, hasCta: true },
                  { prefix: 'new_arrivals', label: 'Section 2: New Arrivals Cards', hasEyebrow: true, hasCta: true },
                  { prefix: 'latest_pieces', label: 'Section 3: Latest Pieces Grid', hasEyebrow: true, hasCta: true },
                  { prefix: 'bestsellers', label: 'Section 4: Bestsellers Grid', hasEyebrow: true, hasCta: true },
                  { prefix: 'spotlights', label: 'Section 5: Featured Spotlights', hasEyebrow: true, hasCta: false },
                  { prefix: 'reviews', label: 'Section 6: Customer Reviews', hasEyebrow: true, hasCta: false },
                ].map((sec) => (
                  <div key={sec.prefix} className="p-4 rounded-2xl bg-butter/25 border border-warm-cream/70 space-y-2.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-burgundy block">
                      {sec.label}
                    </span>
                    <div className={`grid grid-cols-1 ${sec.hasCta ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2.5`}>
                      {sec.hasEyebrow && (
                        <div>
                          <label className="text-[11px] font-semibold text-rustic block mb-1">Eyebrow Label</label>
                          <input
                            type="text"
                            value={settings[`heading_${sec.prefix}_eyebrow`] || ''}
                            onChange={(e) =>
                              setSettings((prev) => ({ ...prev, [`heading_${sec.prefix}_eyebrow`]: e.target.value }))
                            }
                            className={inputClass}
                          />
                        </div>
                      )}
                      <div>
                        <label className="text-[11px] font-semibold text-rustic block mb-1">Main Heading</label>
                        <input
                          type="text"
                          value={settings[`heading_${sec.prefix}_title`] || ''}
                          onChange={(e) =>
                            setSettings((prev) => ({ ...prev, [`heading_${sec.prefix}_title`]: e.target.value }))
                          }
                          className={inputClass}
                        />
                      </div>
                      {sec.hasCta && (
                        <div>
                          <label className="text-[11px] font-semibold text-rustic block mb-1">Right Link Text</label>
                          <input
                            type="text"
                            value={settings[`heading_${sec.prefix}_cta`] || ''}
                            onChange={(e) =>
                              setSettings((prev) => ({ ...prev, [`heading_${sec.prefix}_cta`]: e.target.value }))
                            }
                            className={inputClass}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {/* Our Favorite Designs Heading */}
                <div className="p-4 rounded-2xl bg-butter/25 border border-warm-cream/70 space-y-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-burgundy block">
                    Section 5B: Our Favorite Designs Carousel
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-rustic block mb-1">Carousel Heading</label>
                      <input
                        type="text"
                        value={settings.heading_favorites_title || ''}
                        onChange={(e) =>
                          setSettings((prev) => ({ ...prev, heading_favorites_title: e.target.value }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-rustic block mb-1">Subtitle</label>
                      <input
                        type="text"
                        value={settings.heading_favorites_subtitle || ''}
                        onChange={(e) =>
                          setSettings((prev) => ({ ...prev, heading_favorites_subtitle: e.target.value }))
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={uploadingImage || savingAction}
                className="w-full py-3 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold text-xs shadow-md transition disabled:opacity-60"
              >
                Save
              </button>
            </form>
          )}

          {/* ============================================================== */}
          {/* 4. CATEGORIES MANAGER */}
          {/* ============================================================== */}
          {activeTab === 'categories' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="font-serif text-2xl sm:text-3xl font-normal text-stone-charcoal">
                    Categories Manager
                  </h1>
                  <p className="text-xs text-rustic">
                    Add categories, update titles and descriptions, and upload photos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewCategoryForm((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white text-xs font-bold shadow-sm transition w-fit"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showNewCategoryForm ? 'Cancel' : 'Add New Category'}</span>
                </button>
              </div>

              {showNewCategoryForm && (
                <form
                  onSubmit={handleCreateCategory}
                  className="bg-white rounded-3xl p-5 sm:p-6 border border-warm-cream shadow-soft space-y-3 text-xs"
                >
                  <h3 className="font-serif text-lg text-stone-charcoal">Create New Category</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-stone-charcoal block mb-1">Category Name *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Anklets"
                        value={newCategoryForm.name}
                        onChange={(e) => setNewCategoryForm({ ...newCategoryForm, name: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="font-bold text-stone-charcoal block mb-1">Tagline</label>
                      <input
                        type="text"
                        placeholder="e.g. Delicate Everyday Anklets"
                        value={newCategoryForm.tagline}
                        onChange={(e) => setNewCategoryForm({ ...newCategoryForm, tagline: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Description</label>
                    <input
                      type="text"
                      placeholder="Short editorial description"
                      value={newCategoryForm.description}
                      onChange={(e) => setNewCategoryForm({ ...newCategoryForm, description: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newCategoryForm.image}
                      onChange={(e) => setNewCategoryForm({ ...newCategoryForm, image: e.target.value })}
                      placeholder="Image URL or upload"
                      className={inputClass}
                    />
                    <label
                      onClick={(e) => e.stopPropagation()}
                      className="cursor-pointer px-4 py-2.5 bg-butter hover:bg-warm-cream border border-warm-cream rounded-xl font-bold text-xs flex items-center gap-1.5 shrink-0"
                    >
                      <Upload className="w-4 h-4 text-burgundy" />
                      <span>{uploadingImage ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleFileUpload(e, (url) =>
                            setNewCategoryForm((prev) => ({ ...prev, image: url }))
                          )
                        }
                      />
                    </label>
                  </div>
                  {newCategoryForm.image && (
                    <div className="w-20 h-20 rounded-xl overflow-hidden border border-warm-cream bg-butter/20">
                      <img src={newCategoryForm.image} alt="Category preview" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={uploadingImage || savingAction}
                    className="px-5 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold text-xs shadow-sm disabled:opacity-60"
                  >
                    Save
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="bg-white rounded-3xl p-4 border border-warm-cream/80 shadow-soft flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-butter/40 mb-3 relative">
                        <img src={cat.image} alt={cat.name} className="w-full h-full object-cover" />
                        <span className="absolute top-2.5 right-2.5 bg-white/95 text-stone-charcoal text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
                          {cat.itemCount ?? cat.item_count ?? 0} Products
                        </span>
                      </div>
                      <h3 className="font-serif text-lg text-stone-charcoal">{cat.name}</h3>
                      <p className="text-[11px] font-medium text-burgundy">{cat.tagline}</p>
                      <p className="text-xs text-rustic mt-1 line-clamp-2">{cat.description}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setModalError('');
                          setEditingCategory(cat);
                        }}
                        className="flex-1 py-2.5 rounded-xl border border-warm-cream bg-butter/40 hover:bg-butter text-xs font-bold text-stone-charcoal flex items-center justify-center gap-1.5 transition"
                      >
                        <Edit className="w-3.5 h-3.5 text-burgundy" />
                        <span>Edit Category</span>
                      </button>
                      <button
                        onClick={() => handleDeleteCategory(cat.id)}
                        className="p-2.5 rounded-xl border border-warm-cream text-rustic hover:text-red-700 hover:bg-red-50 transition"
                        title="Delete category"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 5. PRODUCTS & INVENTORY */}
          {/* ============================================================== */}
          {activeTab === 'products' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="font-serif text-2xl sm:text-3xl font-normal text-stone-charcoal">
                    Products &amp; Inventory
                  </h1>
                  <p className="text-xs text-rustic">
                    Add new jewellery, upload product images, and adjust pricing &amp; stock.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setModalError('');
                    setIsNewProductModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white text-xs font-bold shadow-sm transition w-fit"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Product</span>
                </button>
              </div>

              <div className="bg-white rounded-3xl border border-warm-cream/80 overflow-hidden shadow-soft">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-butter/50 text-rustic font-semibold border-b border-warm-cream">
                      <tr>
                        <th className="py-3 px-4">Item</th>
                        <th className="py-3 px-3">Category</th>
                        <th className="py-3 px-3">Price</th>
                        <th className="py-3 px-3">Stock</th>
                        <th className="py-3 px-3">Flags</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-warm-cream/50">
                      {products.map((product) => (
                        <tr key={product.id} className="hover:bg-butter/20 transition">
                          <td className="py-3 px-4 flex items-center gap-3">
                            <img
                              src={product.images?.[0] || '/assets/products/classic-solitaire.jpg'}
                              alt={product.name}
                              className="w-11 h-11 rounded-xl object-cover bg-butter/30 border border-warm-cream/60 shrink-0"
                            />
                            <div>
                              <span className="font-serif text-sm text-stone-charcoal block">{product.name}</span>
                              <span className="text-[11px] text-rustic">{product.purity}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 capitalize font-medium">{product.category}</td>
                          <td className="py-3 px-3">
                            <span className="font-bold text-stone-charcoal">
                              ₹{product.price?.toLocaleString('en-IN')}
                            </span>
                            <span className="text-[10px] text-rustic line-through block">
                              ₹{product.originalPrice?.toLocaleString('en-IN')}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            {(() => {
                              const currentStock = Math.max(0, Number(product.stockQuantity ?? 0));
                              const isSavingStock = Boolean(stockSavingIds[product.id]);
                              const isLow = currentStock <= 20;
                              return (
                                <div className="inline-flex items-center gap-1 rounded-full bg-butter/60 border border-warm-cream px-1.5 py-1">
                                  <button
                                    type="button"
                                    disabled={isSavingStock || currentStock <= 0}
                                    onClick={() => handleAdjustProductStock(product, -1)}
                                    aria-label={`Decrease stock for ${product.name}`}
                                    title="Decrease stock by 1"
                                    className="w-6 h-6 rounded-full bg-white hover:bg-butter border border-warm-cream text-stone-charcoal flex items-center justify-center transition disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span
                                    className={`min-w-[2.2rem] text-center tabular-nums font-semibold ${
                                      isLow ? 'text-burgundy font-bold' : 'text-stone-charcoal'
                                    }`}
                                  >
                                    {currentStock}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isSavingStock}
                                    onClick={() => handleAdjustProductStock(product, 1)}
                                    aria-label={`Increase stock for ${product.name}`}
                                    title="Increase stock by 1"
                                    className="w-6 h-6 rounded-full bg-white hover:bg-butter border border-warm-cream text-burgundy flex items-center justify-center transition disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-3 px-3 space-x-1">
                            {product.isBestseller && (
                              <span className="text-[9px] bg-golden/20 text-stone-charcoal px-1.5 py-0.5 rounded font-medium">
                                Bestseller
                              </span>
                            )}
                            {product.isNew && (
                              <span className="text-[9px] bg-burgundy/10 text-burgundy px-1.5 py-0.5 rounded font-medium">
                                New
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => {
                                  setModalError('');
                                  setEditingProduct(product);
                                }}
                                className="p-1.5 rounded-lg text-rustic hover:text-burgundy hover:bg-butter transition"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteProduct(product.id)}
                                className="p-1.5 rounded-lg text-rustic hover:text-red-700 hover:bg-red-50 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 6. COUPONS MANAGER */}
          {/* ============================================================== */}
          {activeTab === 'coupons' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-normal text-stone-charcoal">
                  Coupons Manager
                </h1>
                <p className="text-xs text-rustic">
                  Create, pause, or update discount coupons. Only active coupons created here work at checkout.
                </p>
              </div>

              {/* Create New Coupon Form */}
              <form
                onSubmit={handleCreateCoupon}
                className="bg-white rounded-3xl p-5 sm:p-6 border border-warm-cream shadow-soft space-y-4"
              >
                <h3 className="font-serif text-lg text-stone-charcoal">Create New Coupon</h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Coupon Code</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. WELCOME10"
                      value={newCouponForm.code}
                      onChange={(e) =>
                        setNewCouponForm({ ...newCouponForm, code: e.target.value.toUpperCase() })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Discount Type</label>
                    <select
                      value={newCouponForm.discount_type}
                      onChange={(e) =>
                        setNewCouponForm({ ...newCouponForm, discount_type: e.target.value })
                      }
                      className={inputClass}
                    >
                      <option value="flat">Flat Amount (₹)</option>
                      <option value="percent">Percentage (%)</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">
                      Discount Value ({newCouponForm.discount_type === 'percent' ? '%' : '₹'})
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      placeholder={newCouponForm.discount_type === 'percent' ? '10' : '500'}
                      value={newCouponForm.discount_value}
                      onChange={(e) =>
                        setNewCouponForm({ ...newCouponForm, discount_value: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Min Order (₹)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={newCouponForm.min_order}
                      onChange={(e) =>
                        setNewCouponForm({ ...newCouponForm, min_order: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Expires on (optional)</label>
                    <input
                      type="date"
                      value={newCouponForm.expires_on}
                      onChange={(e) => setNewCouponForm({ ...newCouponForm, expires_on: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Usage limit (optional)</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      placeholder="Unlimited"
                      value={newCouponForm.max_uses}
                      onChange={(e) => setNewCouponForm({ ...newCouponForm, max_uses: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <label className="flex items-center gap-2 sm:col-span-2 self-end pb-2 font-semibold text-stone-charcoal">
                    <input
                      type="checkbox"
                      checked={Boolean(newCouponForm.is_hidden)}
                      onChange={(e) =>
                        setNewCouponForm({ ...newCouponForm, is_hidden: e.target.checked ? 1 : 0 })
                      }
                    />
                    Secret code (not shown to shoppers on the site)
                  </label>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white text-xs font-bold shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Coupon</span>
                </button>
              </form>

              {/* Existing Coupons List */}
              <div className="bg-white rounded-3xl border border-warm-cream/80 overflow-hidden shadow-soft">
                {coupons.length === 0 ? (
                  <div className="p-8 text-center text-xs text-rustic">
                    No coupons created yet. Add one above to offer a promo code to customers.
                  </div>
                ) : (
                  <div className="divide-y divide-warm-cream/60">
                    {coupons.map((cpn) => (
                      <div
                        key={cpn.id}
                        className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm tracking-wider text-burgundy">
                              {cpn.code}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                cpn.is_active
                                  ? 'bg-green-100 text-green-700'
                                  : 'bg-gray-100 text-gray-500'
                              }`}
                            >
                              {cpn.is_active ? 'Active' : 'Paused'}
                            </span>
                          </div>
                          <p className="text-xs text-rustic mt-0.5">
                            {cpn.discount_type === 'percent'
                              ? `${cpn.discount_value}% OFF`
                              : `Flat ₹${Number(cpn.discount_value).toLocaleString('en-IN')} OFF`}
                            {Number(cpn.min_order) > 0
                              ? ` • Min order ₹${Number(cpn.min_order).toLocaleString('en-IN')}`
                              : ' • No minimum order'}
                            {` • Used ${Number(cpn.used_count || 0)}${
                              cpn.max_uses ? ` of ${cpn.max_uses}` : ''
                            } times`}
                            {cpn.expires_at ? ` • Expires ${couponDateToInput(cpn.expires_at)}` : ''}
                            {Number(cpn.is_hidden) === 1 ? ' • Secret' : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              handleSaveCoupon({ ...cpn, is_active: cpn.is_active ? 0 : 1 })
                            }
                            className="px-3 py-1.5 rounded-xl border border-warm-cream bg-butter/40 hover:bg-butter text-xs font-semibold text-stone-charcoal transition"
                          >
                            {cpn.is_active ? 'Pause' : 'Activate'}
                          </button>
                          <button
                            onClick={() => setEditingCoupon(cpn)}
                            className="p-1.5 rounded-lg text-rustic hover:text-burgundy hover:bg-butter transition"
                            title="Edit coupon"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteCoupon(cpn.id)}
                            className="p-1.5 rounded-lg text-rustic hover:text-red-700 hover:bg-red-50 transition"
                            title="Delete coupon"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 7. ORDERS */}
          {/* ============================================================== */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-normal text-stone-charcoal">
                  Customer Orders ({orders.length})
                </h1>
                <p className="text-xs text-rustic">Track orders and update delivery statuses in real time.</p>
              </div>

              <div className="space-y-4">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="bg-white rounded-3xl p-5 sm:p-6 border border-warm-cream/80 shadow-soft space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-warm-cream/60 gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-serif text-lg text-stone-charcoal">Order #{order.id}</span>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                              order.order_source === 'whatsapp' || order.order_source === 'offline'
                                ? 'bg-stone-charcoal/10 text-stone-charcoal'
                                : 'bg-burgundy/10 text-burgundy'
                            }`}
                          >
                            {order.order_source === 'whatsapp'
                              ? 'WhatsApp Order (No Shiprocket)'
                              : order.order_source === 'offline'
                              ? 'Offline Order (No Shiprocket)'
                              : 'Website Order • Shiprocket'}
                          </span>
                          {order.payment_status && (
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                                order.payment_status === 'Paid'
                                  ? 'bg-green-100 text-green-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {order.payment_status}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-rustic block mt-0.5">
                          Placed on {order.created_at?.slice(0, 16)} • Payment: {order.payment_method}
                          {order.razorpay_payment_id && (
                            <> • Razorpay ID: {order.razorpay_payment_id}</>
                          )}
                          {order.shiprocket_order_id && (
                            <> • Shiprocket Order #{order.shiprocket_order_id}</>
                          )}
                          {order.shiprocket_shipment_id && (
                            <> • Shipment #{order.shiprocket_shipment_id}</>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-rustic">Status:</span>
                        <select
                          value={order.status}
                          onChange={(e) => handleUpdateOrderStatus(order.id, e.target.value)}
                          className="text-xs font-bold py-1.5 px-3 rounded-full border border-warm-cream bg-butter/40 outline-none cursor-pointer"
                        >
                          <option value="Pending">Pending (not confirmed)</option>
                          <option value="Confirmed">Confirmed</option>
                          <option value="Processing">Processing</option>
                          <option value="Shipped">Shipped</option>
                          <option value="Delivered">Delivered</option>
                          <option value="Cancelled">Cancelled</option>
                          <option value="Returned">Returned</option>
                          <option value="Needs Review">Needs Review (paid, stock short)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="font-bold text-stone-charcoal block mb-1">Customer</span>
                        <p className="text-stone-charcoal">{order.customer_name}</p>
                        <p className="text-rustic">{order.customer_email}</p>
                        <p className="text-rustic">{order.customer_phone}</p>
                      </div>
                      <div>
                        <span className="font-bold text-stone-charcoal block mb-1">Delivery Address</span>
                        <p className="text-rustic">
                          {order.deliveryAddress?.line1}, {order.deliveryAddress?.city} -{' '}
                          {order.deliveryAddress?.pincode}, {order.deliveryAddress?.state}
                        </p>
                      </div>
                    </div>

                    <div className="bg-butter/30 rounded-2xl p-3 border border-warm-cream/60">
                      <div className="space-y-1.5">
                        {order.items?.map((it, idx) => (
                          <div key={idx} className="flex justify-between text-xs text-stone-charcoal">
                            <span>
                              {it.name || it.product?.name} {it.size ? `(Size: ${it.size})` : ''} ×{' '}
                              {it.quantity || 1}
                            </span>
                            <span className="font-bold">
                              ₹{((it.price || it.product?.price || 0) * (it.quantity || 1)).toLocaleString('en-IN')}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3 pt-2 border-t border-warm-cream/60 flex justify-between text-xs font-bold text-stone-charcoal">
                        <span>Total Paid</span>
                        <span className="font-serif text-sm">₹{order.total?.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 8. CUSTOMER REVIEWS MODERATION */}
          {/* ============================================================== */}
          {activeTab === 'reviews' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-normal text-stone-charcoal">
                  Customer Reviews Moderation
                </h1>
                <p className="text-xs text-rustic">
                  Publish, hide, or remove customer reviews displayed on the live storefront.
                </p>
              </div>

              {reviews.length === 0 ? (
                <div className="bg-white rounded-3xl p-8 border border-warm-cream text-center text-xs text-rustic">
                  No customer reviews yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {reviews.map((rev) => {
                    const isApproved = Number(rev.is_approved) === 1;
                    return (
                      <div
                        key={rev.id}
                        className="bg-white rounded-3xl p-5 border border-warm-cream/80 shadow-soft flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-bold text-sm text-stone-charcoal">
                                {rev.customer_name}
                                {rev.location ? ` · ${rev.location}` : ''}
                              </h3>
                              <p className="text-[11px] text-rustic">
                                {rev.customer_email || 'Curated / Seeded'} • {rev.created_at?.slice(0, 10)}
                              </p>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                isApproved
                                  ? 'bg-green-50 text-green-700 border border-green-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {isApproved ? 'Published' : 'Hidden'}
                            </span>
                          </div>

                          <div className="flex items-center gap-0.5 text-amber-500">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`w-3.5 h-3.5 ${
                                  i < Number(rev.rating || 5) ? 'fill-amber-400 text-amber-500' : 'text-warm-cream'
                                }`}
                              />
                            ))}
                          </div>

                          {rev.title && (
                            <p className="text-xs font-bold text-stone-charcoal">{rev.title}</p>
                          )}
                          <p className="text-xs text-rustic leading-relaxed">{rev.comment}</p>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-warm-cream/60">
                          <button
                            type="button"
                            onClick={() => handleToggleReviewApproval(rev)}
                            className={`flex-1 py-2 rounded-full text-xs font-bold border transition ${
                              isApproved
                                ? 'border-amber-200 text-amber-800 hover:bg-amber-50'
                                : 'border-green-200 text-green-800 hover:bg-green-50'
                            }`}
                          >
                            {isApproved ? 'Hide Review' : 'Approve & Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteReview(rev.id)}
                            className="p-2 rounded-full border border-red-200 text-red-600 hover:bg-red-50 transition"
                            title="Delete review"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* 9. REGISTERED CUSTOMERS DIRECTORY */}
          {/* ============================================================== */}
          {activeTab === 'customers' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-normal text-stone-charcoal">
                  Registered Customers
                </h1>
                <p className="text-xs text-rustic">
                  Registered customer accounts and their order history.
                </p>
              </div>

              {customers.length === 0 ? (
                <div className="bg-white rounded-3xl p-8 border border-warm-cream text-center text-xs text-rustic">
                  No registered customer accounts yet.
                </div>
              ) : (
                <div className="bg-white rounded-3xl border border-warm-cream/80 shadow-soft overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-butter/40 text-rustic uppercase text-[10px] tracking-wider border-b border-warm-cream">
                        <tr>
                          <th className="py-3.5 px-4 font-bold">Customer</th>
                          <th className="py-3.5 px-4 font-bold">Email</th>
                          <th className="py-3.5 px-4 font-bold">Phone</th>
                          <th className="py-3.5 px-4 font-bold">Joined</th>
                          <th className="py-3.5 px-4 font-bold text-right">Orders</th>
                          <th className="py-3.5 px-4 font-bold text-right">Total Spent</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-warm-cream/60">
                        {customers.map((c) => (
                          <tr key={c.id} className="hover:bg-butter/20">
                            <td className="py-3 px-4 font-bold text-stone-charcoal">{c.name || '—'}</td>
                            <td className="py-3 px-4 text-rustic">{c.email}</td>
                            <td className="py-3 px-4 text-rustic">{c.phone || 'Not provided'}</td>
                            <td className="py-3 px-4 text-rustic">{c.created_at?.slice(0, 10) || '—'}</td>
                            <td className="py-3 px-4 text-right font-semibold">{c.orderCount || 0}</td>
                            <td className="py-3 px-4 text-right font-serif font-bold text-stone-charcoal">
                              ₹{Number(c.totalSpent || 0).toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* 10. STORE RULES, SPLASH & SUPPORT + SHIPROCKET PICKUP MANAGER */}
          {/* ============================================================== */}
          {activeTab === 'settings' && (
            <div className="space-y-6 max-w-3xl">
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-warm-cream/80 shadow-soft space-y-5">
                <div>
                  <h1 className="font-serif text-2xl sm:text-3xl font-normal text-stone-charcoal">
                    Store Rules &amp; Support
                  </h1>
                  <p className="text-xs text-rustic">
                    Controls active shipping thresholds and customer care contact details.
                  </p>
                </div>

                <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Free Shipping Above (₹)</label>
                    <input
                      type="number"
                      value={settings.free_shipping_threshold || ''}
                      onChange={(e) => setSettings({ ...settings, free_shipping_threshold: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Customer Support Phone</label>
                    <input
                      type="text"
                      value={settings.support_phone || ''}
                      onChange={(e) => setSettings({ ...settings, support_phone: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Customer Support Email</label>
                    <input
                      type="email"
                      value={settings.support_email || ''}
                      onChange={(e) => setSettings({ ...settings, support_email: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Store Business Address (Footer)</label>
                    <textarea
                      rows={2}
                      value={settings.store_address || ''}
                      onChange={(e) => setSettings({ ...settings, store_address: e.target.value })}
                      placeholder="Shathavahana Nagar, Road No. 4, Plot No. 76, LB Nagar, Hyderabad - 500074"
                      className={inputClass}
                    />
                  </div>

                  {/* Intro Splash Screen Settings */}
                  <div className="p-4 rounded-2xl bg-butter/30 border border-warm-cream space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-stone-charcoal flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-burgundy" />
                        <span>Storefront Intro Splash Screen</span>
                      </span>
                      <label className="flex items-center gap-2 cursor-pointer font-semibold text-burgundy">
                        <input
                          type="checkbox"
                          checked={
                            String(settings.splash_enabled ?? '1') !== '0' &&
                            String(settings.splash_enabled ?? '1') !== 'false'
                          }
                          onChange={(e) =>
                            setSettings({ ...settings, splash_enabled: e.target.checked ? '1' : '0' })
                          }
                        />
                        <span>
                          {String(settings.splash_enabled ?? '1') !== '0' &&
                          String(settings.splash_enabled ?? '1') !== 'false'
                            ? 'Enabled'
                            : 'Disabled'}
                        </span>
                      </label>
                    </div>
                    <div>
                      <label className="font-semibold text-rustic block mb-1">
                        Splash Duration (milliseconds, e.g. 4000)
                      </label>
                      <input
                        type="number"
                        min="500"
                        max="10000"
                        step="100"
                        value={settings.splash_duration || '4000'}
                        onChange={(e) => setSettings((prev) => ({ ...prev, splash_duration: e.target.value }))}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-rustic flex items-center gap-1 mb-1">
                        <Film className="w-3.5 h-3.5 text-burgundy" />
                        <span>Splash Intro Video (MP4 / WebM under 14 MB)</span>
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={settings.splash_video || ''}
                          onChange={(e) => setSettings((prev) => ({ ...prev, splash_video: e.target.value }))}
                          placeholder="/assets/splash-screen.mp4"
                          className={inputClass}
                        />
                        <label
                          onClick={(e) => e.stopPropagation()}
                          className="cursor-pointer px-3 py-2 bg-butter hover:bg-warm-cream border border-warm-cream rounded-xl font-bold text-xs flex items-center gap-1 shrink-0"
                        >
                          <Upload className="w-3.5 h-3.5 text-burgundy" />
                          <span>{uploadingImage ? 'Uploading...' : 'Upload Video'}</span>
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            className="hidden"
                            onChange={(e) =>
                              handleFileUpload(e, (url) =>
                                setSettings((prev) => ({ ...prev, splash_video: url }))
                              )
                            }
                          />
                        </label>
                      </div>
                      {settings.splash_video && (
                        <div className="mt-2 aspect-[16/7] rounded-xl overflow-hidden border border-warm-cream bg-stone-charcoal">
                          <video
                            src={settings.splash_video}
                            autoPlay
                            muted
                            loop
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold text-xs shadow-md transition"
                  >
                    Save
                  </button>
                </form>
              </div>

              {/* Shiprocket Store Pickup Address Card */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-warm-cream/80 shadow-soft space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-serif text-xl sm:text-2xl font-normal text-stone-charcoal flex items-center gap-2">
                        <Truck className="w-5 h-5 text-burgundy" />
                        <span>Shiprocket Store Pickup Address</span>
                      </h2>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-burgundy/10 text-burgundy">
                        Active: {pickupData.activePickupLocation || 'Primary'}
                      </span>
                    </div>
                    <p className="text-xs text-rustic mt-1">
                      Used automatically for shipping rates and Shiprocket pickup.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={fetchShiprocketPickups}
                      disabled={loadingPickups}
                      className="p-2 rounded-full border border-warm-cream hover:bg-butter text-stone-charcoal transition"
                      title="Refresh pickup locations from Shiprocket"
                    >
                      <RefreshCw className={`w-4 h-4 ${loadingPickups ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddPickupForm((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-burgundy hover:bg-burgundy-hover text-white text-xs font-bold shadow-sm transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{showAddPickupForm ? 'Cancel' : 'Add New Pickup Address'}</span>
                    </button>
                  </div>
                </div>

                {/* Add New Pickup Location Form */}
                {showAddPickupForm && (
                  <form
                    onSubmit={handleAddPickup}
                    className="p-4 sm:p-5 rounded-2xl bg-butter/35 border border-warm-cream space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-burgundy uppercase tracking-wider text-[11px]">
                        Register New Shiprocket Pickup Address
                      </span>
                      <span className="text-[10px] text-rustic">Shiprocket requires a unique nickname per address</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-stone-charcoal block mb-1">Location Nickname *</label>
                        <input
                          type="text"
                          required
                          maxLength={36}
                          placeholder="e.g. Hyderabad-Studio-2"
                          value={newPickupForm.pickup_location}
                          onChange={(e) => setNewPickupForm({ ...newPickupForm, pickup_location: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="font-bold text-stone-charcoal block mb-1">Contact Name *</label>
                        <input
                          type="text"
                          required
                          value={newPickupForm.name}
                          onChange={(e) => setNewPickupForm({ ...newPickupForm, name: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="font-bold text-stone-charcoal block mb-1">10-Digit Phone *</label>
                        <input
                          type="tel"
                          required
                          value={newPickupForm.phone}
                          onChange={(e) => setNewPickupForm({ ...newPickupForm, phone: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="font-bold text-stone-charcoal block mb-1">Contact Email *</label>
                        <input
                          type="email"
                          required
                          value={newPickupForm.email}
                          onChange={(e) => setNewPickupForm({ ...newPickupForm, email: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-bold text-stone-charcoal block mb-1">
                        Address Line 1 (Include House / Plot / Flat No.) *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Plot No. 76, H.No. 3-2-103, Shathavahana Nagar, Road No. 4"
                        value={newPickupForm.address}
                        onChange={(e) => setNewPickupForm({ ...newPickupForm, address: e.target.value })}
                        className={inputClass}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="sm:col-span-1">
                        <label className="font-bold text-stone-charcoal block mb-1">PIN Code *</label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          placeholder="500074"
                          value={newPickupForm.pin_code}
                          onChange={(e) => setNewPickupForm({ ...newPickupForm, pin_code: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="font-bold text-stone-charcoal block mb-1">City *</label>
                        <input
                          type="text"
                          required
                          value={newPickupForm.city}
                          onChange={(e) => setNewPickupForm({ ...newPickupForm, city: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="font-bold text-stone-charcoal block mb-1">State *</label>
                        <input
                          type="text"
                          required
                          value={newPickupForm.state}
                          onChange={(e) => setNewPickupForm({ ...newPickupForm, state: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="font-bold text-stone-charcoal block mb-1">Landmark (Opt.)</label>
                        <input
                          type="text"
                          placeholder="LB Nagar"
                          value={newPickupForm.address_2}
                          onChange={(e) => setNewPickupForm({ ...newPickupForm, address_2: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 font-semibold text-stone-charcoal cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={newPickupForm.setAsActive}
                        onChange={(e) => setNewPickupForm({ ...newPickupForm, setAsActive: e.target.checked })}
                      />
                      <span>Set as active store pickup address immediately</span>
                    </label>

                    <button
                      type="submit"
                      disabled={savingPickup}
                      className="px-5 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold text-xs shadow-sm transition disabled:opacity-60"
                    >
                      {savingPickup ? 'Saving...' : 'Save Pickup Address'}
                    </button>
                  </form>
                )}

                {/* Registered Pickup Addresses List */}
                <div className="space-y-3">
                  {!pickupData.configured ? (
                    <div className="p-4 rounded-2xl bg-butter/40 border border-warm-cream text-xs text-rustic">
                      Shiprocket credentials are not configured on this server yet.
                    </div>
                  ) : pickupData.locations.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-butter/40 border border-warm-cream text-xs text-rustic">
                      {loadingPickups
                        ? 'Loading registered pickup addresses from Shiprocket...'
                        : 'No pickup addresses found in Shiprocket yet. Add one above.'}
                    </div>
                  ) : (
                    pickupData.locations.map((loc) => {
                      const isActive =
                        String(loc.pickup_location || '').trim().toLowerCase() ===
                        String(pickupData.activePickupLocation || '').trim().toLowerCase();
                      return (
                        <div
                          key={loc.id || loc.pickup_location}
                          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                            isActive
                              ? 'border-burgundy bg-burgundy/5'
                              : 'border-warm-cream bg-butter/20'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <MapPin className="w-3.5 h-3.5 text-burgundy shrink-0" />
                              <span className="font-bold text-stone-charcoal text-sm">
                                {loc.pickup_location}
                              </span>
                              {loc.is_primary_location === 1 && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-stone-charcoal/10 text-stone-charcoal font-semibold">
                                  Shiprocket Primary
                                </span>
                              )}
                              {isActive && (
                                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-burgundy text-white font-bold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Active Pickup
                                </span>
                              )}
                            </div>
                            <p className="text-rustic">
                              {loc.address}
                              {loc.address_2 ? `, ${loc.address_2}` : ''} — {loc.city}, {loc.state}{' '}
                              <strong>{loc.pin_code}</strong>
                            </p>
                            <p className="text-[11px] text-rustic/80">
                              Contact: {loc.name} • {loc.phone} • {loc.email}
                            </p>
                          </div>

                          {!isActive && (
                            <button
                              type="button"
                              disabled={savingPickup}
                              onClick={() => handleSetActivePickup(loc.pickup_location)}
                              className="px-4 py-2 rounded-full border border-burgundy text-burgundy hover:bg-burgundy hover:text-white font-bold text-[11px] transition shrink-0 disabled:opacity-50"
                            >
                              Set as Active
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <p className="text-[11px] text-rustic/85 border-t border-warm-cream/60 pt-3">
                  Note: You can add new pickup addresses here. To edit an existing address, update it in Shiprocket or add a new address below and click <strong>Set as Active</strong>.
                </p>
              </div>

              {/* Admin Password Security Card */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-warm-cream/80 shadow-soft space-y-5">
                <div>
                  <h2 className="font-serif text-xl sm:text-2xl font-normal text-stone-charcoal flex items-center gap-2">
                    <Lock className="w-5 h-5 text-burgundy" />
                    <span>Admin Account &amp; Password</span>
                  </h2>
                  <p className="text-xs text-rustic mt-1">
                    Signed in as <strong>{adminUser.email}</strong>. Update your admin password at any time.
                  </p>
                </div>

                <form onSubmit={handleChangeAdminPassword} className="space-y-3 text-xs">
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Current Password</label>
                    <div className="relative">
                      <input
                        type={showRulePass.current ? 'text' : 'password'}
                        required
                        value={passwordForm.currentPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRulePass((p) => ({ ...p, current: !p.current }))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-rustic hover:text-burgundy"
                        aria-label={showRulePass.current ? 'Hide password' : 'Show password'}
                      >
                        {showRulePass.current ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-stone-charcoal block mb-1">New Password (min 8 chars)</label>
                      <div className="relative">
                        <input
                          type={showRulePass.next ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={passwordForm.newPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                          className={`${inputClass} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowRulePass((p) => ({ ...p, next: !p.next }))}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-rustic hover:text-burgundy"
                          aria-label={showRulePass.next ? 'Hide password' : 'Show password'}
                        >
                          {showRulePass.next ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="font-bold text-stone-charcoal block mb-1">Confirm New Password</label>
                      <div className="relative">
                        <input
                          type={showRulePass.confirm ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={passwordForm.confirmPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                          className={`${inputClass} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowRulePass((p) => ({ ...p, confirm: !p.confirm }))}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-rustic hover:text-burgundy"
                          aria-label={showRulePass.confirm ? 'Hide password' : 'Show password'}
                        >
                          {showRulePass.confirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="px-6 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold text-xs shadow-sm transition disabled:opacity-60"
                  >
                    {changingPassword ? 'Updating...' : 'Update Admin Password'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ============================================================== */}
      {/* EDIT BANNER MODAL */}
      {/* ============================================================== */}
      {editingBanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-warm-cream space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-warm-cream">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-burgundy font-bold block">
                  {BANNER_TYPE_LABELS[editingBanner.type] || editingBanner.type}
                </span>
                <h3 className="font-serif text-lg text-stone-charcoal">Edit Banner</h3>
              </div>
              <button onClick={() => setEditingBanner(null)} className="p-1 rounded-full hover:bg-butter">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {modalError && (
                <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              {BANNER_USAGE_NOTES[editingBanner.type] && (
                <div className="p-3 rounded-2xl bg-butter/40 border border-warm-cream text-[11px] text-rustic leading-relaxed">
                  <strong className="text-burgundy">Where this appears:</strong> {BANNER_USAGE_NOTES[editingBanner.type]}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">
                    {editingBanner.type === 'favorite_designs' ? 'Corner Tag' : 'Eyebrow / Badge'}
                  </label>
                  <input
                    type="text"
                    value={editingBanner.badge || ''}
                    onChange={(e) => setEditingBanner({ ...editingBanner, badge: e.target.value })}
                    placeholder={editingBanner.type === 'favorite_designs' ? 'e.g. SMOL' : 'e.g. The Inner Circle'}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Display Order</label>
                  <input
                    type="number"
                    min="1"
                    value={editingBanner.sort_order ?? 1}
                    onChange={(e) =>
                      setEditingBanner({ ...editingBanner, sort_order: parseInt(e.target.value || '1', 10) })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Visibility</label>
                  <select
                    value={editingBanner.is_active ? 1 : 0}
                    onChange={(e) =>
                      setEditingBanner({ ...editingBanner, is_active: parseInt(e.target.value, 10) })
                    }
                    className={inputClass}
                  >
                    <option value={1}>Live (Visible)</option>
                    <option value={0}>Hidden</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-stone-charcoal block mb-1">
                  {editingBanner.type === 'favorite_designs' ? 'Card Title (Bottom Pill)' : 'Banner Title'}
                </label>
                <input
                  type="text"
                  value={editingBanner.title}
                  onChange={(e) => setEditingBanner({ ...editingBanner, title: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="font-bold text-stone-charcoal block mb-1">
                  {editingBanner.type === 'favorite_designs' ? 'Top Caption' : 'Subtitle / Description'}
                </label>
                <input
                  type="text"
                  value={editingBanner.subtitle || ''}
                  onChange={(e) => setEditingBanner({ ...editingBanner, subtitle: e.target.value })}
                  className={inputClass}
                />
              </div>

              {editingBanner.type === 'favorite_designs' ? (
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">
                    Link Destination (Product or Category)
                  </label>
                  <select
                    value={editingBanner.target_category || (products[0]?.id ? `product:${products[0].id}` : 'rings')}
                    onChange={(e) => setEditingBanner({ ...editingBanner, target_category: e.target.value })}
                    className={inputClass}
                  >
                    <optgroup label="Specific Product">
                      {products.map((p) => (
                        <option key={p.id} value={`product:${p.id}`}>
                          {p.name} ({p.category})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Category Page">
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          Category: {c.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Button Text (CTA)</label>
                    <input
                      type="text"
                      value={editingBanner.cta || ''}
                      onChange={(e) => setEditingBanner({ ...editingBanner, cta: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-charcoal block mb-1">Target Category</label>
                    <select
                      value={editingBanner.target_category || 'rings'}
                      onChange={(e) => setEditingBanner({ ...editingBanner, target_category: e.target.value })}
                      className={inputClass}
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="font-bold text-stone-charcoal block mb-1">
                  {editingBanner.type === 'hero' ? 'Banner Image or Video URL' : 'Banner Image URL'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editingBanner.image}
                    onChange={(e) => setEditingBanner({ ...editingBanner, image: e.target.value })}
                    className={inputClass}
                  />
                  <label
                    onClick={(e) => e.stopPropagation()}
                    className="cursor-pointer px-3 py-2 bg-butter hover:bg-warm-cream border border-warm-cream rounded-xl font-bold text-xs flex items-center gap-1 shrink-0"
                  >
                    <Upload className="w-4 h-4 text-burgundy" />
                    <span>{uploadingImage ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept={editingBanner.type === 'hero' ? 'image/*,video/*' : 'image/*'}
                      className="hidden"
                      onChange={(e) =>
                        handleFileUpload(e, (url) =>
                          setEditingBanner((prev) => (prev ? { ...prev, image: url } : prev))
                        )
                      }
                    />
                  </label>
                </div>
                {editingBanner.image && (
                  <div
                    className={`mt-2 rounded-xl overflow-hidden border border-warm-cream bg-butter/30 ${
                      editingBanner.type === 'favorite_designs'
                        ? 'aspect-[4/5] max-w-[200px] mx-auto'
                        : 'aspect-[16/7]'
                    }`}
                  >
                    {editingBanner.image?.match(/\.(mp4|webm)($|\?)/i) ? (
                      <video
                        src={editingBanner.image}
                        autoPlay
                        muted
                        loop
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img src={editingBanner.image} alt="Preview" className="w-full h-full object-cover" />
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBanner(null)}
                  className="flex-1 py-2.5 rounded-full border border-warm-cream text-rustic hover:bg-butter font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={uploadingImage || savingAction}
                  onClick={() => handleSaveBanner(editingBanner)}
                  className="flex-1 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold shadow-sm disabled:opacity-60"
                >
                  {savingAction ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* EDIT CATEGORY MODAL */}
      {/* ============================================================== */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-warm-cream space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-warm-cream">
              <h3 className="font-serif text-lg text-stone-charcoal">Edit Category</h3>
              <button onClick={() => setEditingCategory(null)} className="p-1 rounded-full hover:bg-butter">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              {modalError && (
                <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Category Name</label>
                <input
                  type="text"
                  value={editingCategory.name}
                  onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Tagline</label>
                <input
                  type="text"
                  value={editingCategory.tagline || ''}
                  onChange={(e) => setEditingCategory({ ...editingCategory, tagline: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editingCategory.description || ''}
                  onChange={(e) => setEditingCategory({ ...editingCategory, description: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Category Photo</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editingCategory.image}
                    onChange={(e) => setEditingCategory({ ...editingCategory, image: e.target.value })}
                    className={inputClass}
                  />
                  <label
                    onClick={(e) => e.stopPropagation()}
                    className="cursor-pointer px-3 py-2 bg-butter hover:bg-warm-cream border border-warm-cream rounded-xl font-bold text-xs flex items-center gap-1 shrink-0"
                  >
                    <Upload className="w-4 h-4 text-burgundy" />
                    <span>{uploadingImage ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleFileUpload(e, (url) =>
                          setEditingCategory((prev) => (prev ? { ...prev, image: url } : prev))
                        )
                      }
                    />
                  </label>
                </div>
                {editingCategory.image && (
                  <div className="mt-2 w-20 h-20 rounded-xl overflow-hidden border border-warm-cream bg-butter/20">
                    <img src={editingCategory.image} alt="Category preview" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>
              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="flex-1 py-2.5 rounded-full border border-warm-cream text-rustic hover:bg-butter font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={uploadingImage || savingAction}
                  onClick={() => handleSaveCategory(editingCategory)}
                  className="flex-1 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold shadow-sm disabled:opacity-60"
                >
                  {savingAction ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* EDIT COUPON MODAL */}
      {/* ============================================================== */}
      {editingCoupon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-warm-cream space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-warm-cream">
              <h3 className="font-serif text-lg text-stone-charcoal">Edit Coupon</h3>
              <button onClick={() => setEditingCoupon(null)} className="p-1 rounded-full hover:bg-butter">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Coupon Code</label>
                <input
                  type="text"
                  value={editingCoupon.code}
                  onChange={(e) =>
                    setEditingCoupon({ ...editingCoupon, code: e.target.value.toUpperCase() })
                  }
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Discount Type</label>
                  <select
                    value={editingCoupon.discount_type}
                    onChange={(e) =>
                      setEditingCoupon({ ...editingCoupon, discount_type: e.target.value })
                    }
                    className={inputClass}
                  >
                    <option value="flat">Flat (₹)</option>
                    <option value="percent">Percent (%)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Discount Value</label>
                  <input
                    type="number"
                    value={editingCoupon.discount_value}
                    onChange={(e) =>
                      setEditingCoupon({ ...editingCoupon, discount_value: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Minimum Order (₹)</label>
                <input
                  type="number"
                  value={editingCoupon.min_order || 0}
                  onChange={(e) =>
                    setEditingCoupon({ ...editingCoupon, min_order: e.target.value })
                  }
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Expires on</label>
                  <input
                    type="date"
                    value={
                      editingCoupon.expires_on !== undefined
                        ? editingCoupon.expires_on
                        : couponDateToInput(editingCoupon.expires_at)
                    }
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, expires_on: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Usage limit</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="Unlimited"
                    value={editingCoupon.max_uses ?? ''}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, max_uses: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 font-semibold text-stone-charcoal">
                <input
                  type="checkbox"
                  checked={Number(editingCoupon.is_hidden) === 1}
                  onChange={(e) =>
                    setEditingCoupon({ ...editingCoupon, is_hidden: e.target.checked ? 1 : 0 })
                  }
                />
                Secret code (not shown to shoppers on the site)
              </label>
              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCoupon(null)}
                  className="flex-1 py-2.5 rounded-full border border-warm-cream text-rustic hover:bg-butter font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveCoupon(editingCoupon)}
                  className="flex-1 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold shadow-sm"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* EDIT PRODUCT MODAL */}
      {/* ============================================================== */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-warm-cream space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-warm-cream">
              <h3 className="font-serif text-lg text-stone-charcoal">Edit Product</h3>
              <button onClick={() => setEditingProduct(null)} className="p-1 rounded-full hover:bg-butter">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {modalError && (
                <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Product Title</label>
                <input
                  type="text"
                  value={editingProduct.name}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Category</label>
                  <select
                    value={editingProduct.category || 'rings'}
                    onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                    className={inputClass}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Subtitle</label>
                  <input
                    type="text"
                    value={editingProduct.subtitle || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, subtitle: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Available Sizes (comma separated)</label>
                <input
                  type="text"
                  placeholder="6, 7, 8, 9, 10"
                  value={
                    editingProduct.sizesInput !== undefined
                      ? editingProduct.sizesInput
                      : Array.isArray(editingProduct.sizes)
                      ? editingProduct.sizes.join(', ')
                      : ''
                  }
                  onChange={(e) => setEditingProduct({ ...editingProduct, sizesInput: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Selling Price (₹)</label>
                  <input
                    type="number"
                    value={editingProduct.price}
                    onChange={(e) => setEditingProduct({ ...editingProduct, price: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Original (₹)</label>
                  <input
                    type="number"
                    value={editingProduct.originalPrice ?? editingProduct.original_price ?? ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        originalPrice: e.target.value,
                        original_price: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Stock Units</label>
                  <input
                    type="number"
                    value={editingProduct.stockQuantity ?? editingProduct.stock_quantity ?? 45}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        stockQuantity: e.target.value,
                        stock_quantity: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.isBestseller)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, isBestseller: e.target.checked })
                    }
                  />
                  <span>Bestseller</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.isNew)}
                    onChange={(e) => setEditingProduct({ ...editingProduct, isNew: e.target.checked })}
                  />
                  <span>New Arrival</span>
                </label>
              </div>

              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Purity &amp; Material</label>
                <input
                  type="text"
                  value={editingProduct.purity || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, purity: e.target.value })}
                  className={inputClass}
                />
              </div>

              {/* Packed Dimensions & Weight for Shiprocket */}
              <div className="p-3 rounded-2xl bg-butter/40 border border-warm-cream space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-burgundy text-[11px] uppercase tracking-wider">
                    Packed Dimensions &amp; Weight (Shiprocket)
                  </span>
                  <span className="text-[10px] text-rustic">After packing</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="font-semibold text-stone-charcoal block mb-1">Weight (kg)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.05"
                      value={editingProduct.weightKg ?? editingProduct.weight_kg ?? 0.15}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          weightKg: e.target.value,
                          weight_kg: e.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-stone-charcoal block mb-1">Length (cm)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      value={editingProduct.lengthCm ?? editingProduct.length_cm ?? 12}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          lengthCm: e.target.value,
                          length_cm: e.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-stone-charcoal block mb-1">Breadth (cm)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      value={editingProduct.breadthCm ?? editingProduct.breadth_cm ?? 10}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          breadthCm: e.target.value,
                          breadth_cm: e.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-stone-charcoal block mb-1">Height (cm)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      value={editingProduct.heightCm ?? editingProduct.height_cm ?? 5}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          heightCm: e.target.value,
                          height_cm: e.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editingProduct.description || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="font-bold text-stone-charcoal block mb-1">
                  Product Photos ({Array.isArray(editingProduct.images) ? editingProduct.images.length : 0})
                </label>
                <label
                  onClick={(e) => e.stopPropagation()}
                  className="cursor-pointer w-full py-2.5 bg-butter hover:bg-warm-cream border border-dashed border-burgundy/40 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Upload className="w-4 h-4 text-burgundy" />
                  <span>{uploadingImage ? 'Uploading...' : 'Upload Image File(s)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) =>
                      handleProductImagesUpload(e, (urls) =>
                        setEditingProduct((prev) =>
                          prev
                            ? { ...prev, images: [...(Array.isArray(prev.images) ? prev.images : []), ...urls] }
                            : prev
                        )
                      )
                    }
                  />
                </label>
                {Array.isArray(editingProduct.images) && editingProduct.images.length > 0 && (
                  <div className="mt-2.5 grid grid-cols-4 gap-2">
                    {editingProduct.images.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className={`relative group rounded-xl overflow-hidden border ${
                          idx === 0 ? 'border-burgundy ring-1 ring-burgundy' : 'border-warm-cream'
                        }`}
                      >
                        <img src={imgUrl} alt="" className="w-full h-16 object-cover" />
                        {idx === 0 && (
                          <span className="absolute bottom-1 left-1 bg-burgundy text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full">
                            Main
                          </span>
                        )}
                        <div className="absolute top-1 right-1 flex gap-1">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const reordered = [
                                  imgUrl,
                                  ...editingProduct.images.filter((_, i) => i !== idx),
                                ];
                                setEditingProduct({ ...editingProduct, images: reordered });
                              }}
                              className="p-0.5 rounded-full bg-white/90 text-burgundy shadow-xs"
                              title="Make primary image"
                            >
                              <ArrowUpCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const filtered = editingProduct.images.filter((_, i) => i !== idx);
                              setEditingProduct({ ...editingProduct, images: filtered });
                            }}
                            className="p-0.5 rounded-full bg-white/90 text-red-600 shadow-xs"
                            title="Remove photo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="flex-1 py-2.5 rounded-full border border-warm-cream text-rustic hover:bg-butter font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={uploadingImage || savingAction}
                  onClick={() => handleSaveProduct(editingProduct)}
                  className="flex-1 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold shadow-sm disabled:opacity-60"
                >
                  {savingAction ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* ADD NEW PRODUCT MODAL */}
      {/* ============================================================== */}
      {isNewProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-warm-cream space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-warm-cream">
              <h3 className="font-serif text-lg text-stone-charcoal">Add New Jewellery Item</h3>
              <button onClick={() => setIsNewProductModalOpen(false)} className="p-1 rounded-full hover:bg-butter">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="space-y-3">
              {modalError && (
                <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Product Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Royal Emerald Cut Ring"
                  value={newProductForm.name}
                  onChange={(e) => setNewProductForm({ ...newProductForm, name: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Category</label>
                  <select
                    value={newProductForm.category}
                    onChange={(e) => setNewProductForm({ ...newProductForm, category: e.target.value })}
                    className={inputClass}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Purity</label>
                  <input
                    type="text"
                    value={newProductForm.purity}
                    onChange={(e) => setNewProductForm({ ...newProductForm, purity: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Selling Price (₹)</label>
                  <input
                    type="number"
                    required
                    placeholder="1490"
                    value={newProductForm.price}
                    onChange={(e) => setNewProductForm({ ...newProductForm, price: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Original Price (₹)</label>
                  <input
                    type="number"
                    placeholder="1990"
                    value={newProductForm.originalPrice}
                    onChange={(e) => setNewProductForm({ ...newProductForm, originalPrice: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-bold text-stone-charcoal block mb-1">Stock Count</label>
                  <input
                    type="number"
                    value={newProductForm.stockQuantity}
                    onChange={(e) => setNewProductForm({ ...newProductForm, stockQuantity: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-stone-charcoal block mb-1">
                  Product Photos ({Array.isArray(newProductForm.images) ? newProductForm.images.length : 0})
                </label>
                <label
                  onClick={(e) => e.stopPropagation()}
                  className="cursor-pointer w-full py-2.5 bg-butter hover:bg-warm-cream border border-dashed border-burgundy/40 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Upload className="w-4 h-4 text-burgundy" />
                  <span>{uploadingImage ? 'Uploading...' : 'Upload Photo(s) from Device'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) =>
                      handleProductImagesUpload(e, (urls) =>
                        setNewProductForm((prev) => ({
                          ...prev,
                          images: [...(Array.isArray(prev.images) ? prev.images : []), ...urls],
                        }))
                      )
                    }
                  />
                </label>
                {Array.isArray(newProductForm.images) && newProductForm.images.length > 0 && (
                  <div className="mt-2.5 grid grid-cols-4 gap-2">
                    {newProductForm.images.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className={`relative rounded-xl overflow-hidden border ${
                          idx === 0 ? 'border-burgundy ring-1 ring-burgundy' : 'border-warm-cream'
                        }`}
                      >
                        <img src={imgUrl} alt="" className="w-full h-16 object-cover" />
                        {idx === 0 && (
                          <span className="absolute bottom-1 left-1 bg-burgundy text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full">
                            Main
                          </span>
                        )}
                        <div className="absolute top-1 right-1 flex gap-1">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const reordered = [
                                  imgUrl,
                                  ...newProductForm.images.filter((_, i) => i !== idx),
                                ];
                                setNewProductForm({ ...newProductForm, images: reordered });
                              }}
                              className="p-0.5 rounded-full bg-white/90 text-burgundy shadow-xs"
                              title="Make primary image"
                            >
                              <ArrowUpCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const filtered = newProductForm.images.filter((_, i) => i !== idx);
                              setNewProductForm({ ...newProductForm, images: filtered });
                            }}
                            className="p-0.5 rounded-full bg-white/90 text-red-600 shadow-xs"
                            title="Remove photo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Available Sizes (comma separated)</label>
                <input
                  type="text"
                  placeholder="6, 7, 8, 9, 10"
                  value={newProductForm.sizes}
                  onChange={(e) => setNewProductForm({ ...newProductForm, sizes: e.target.value })}
                  className={inputClass}
                />
              </div>

              {/* Packed Dimensions & Weight for Shiprocket */}
              <div className="p-3 rounded-2xl bg-butter/40 border border-warm-cream space-y-2">
                <div>
                  <span className="font-bold text-burgundy text-[11px] uppercase tracking-wider block">
                    Packed Dimensions &amp; Estimated Weight (Shiprocket)
                  </span>
                  <span className="text-[10px] text-rustic block">
                    Estimate packed box size &amp; weight before creating product for live Shiprocket rates.
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="font-semibold text-stone-charcoal block mb-1">Weight (kg)</label>
                    <input
                      type="number"
                      required
                      step="0.01"
                      min="0.05"
                      value={newProductForm.weightKg}
                      onChange={(e) => setNewProductForm({ ...newProductForm, weightKg: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-stone-charcoal block mb-1">Length (cm)</label>
                    <input
                      type="number"
                      required
                      step="0.5"
                      min="1"
                      value={newProductForm.lengthCm}
                      onChange={(e) => setNewProductForm({ ...newProductForm, lengthCm: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-stone-charcoal block mb-1">Breadth (cm)</label>
                    <input
                      type="number"
                      required
                      step="0.5"
                      min="1"
                      value={newProductForm.breadthCm}
                      onChange={(e) => setNewProductForm({ ...newProductForm, breadthCm: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-stone-charcoal block mb-1">Height (cm)</label>
                    <input
                      type="number"
                      required
                      step="0.5"
                      min="1"
                      value={newProductForm.heightCm}
                      onChange={(e) => setNewProductForm({ ...newProductForm, heightCm: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="font-bold text-stone-charcoal block mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Crafted in 18K vermeil with brilliant sparkle..."
                  value={newProductForm.description}
                  onChange={(e) => setNewProductForm({ ...newProductForm, description: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewProductModalOpen(false)}
                  className="flex-1 py-2.5 rounded-full border border-warm-cream text-rustic hover:bg-butter font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingImage || savingAction}
                  className="flex-1 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-bold shadow-sm disabled:opacity-60"
                >
                  {savingAction ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
