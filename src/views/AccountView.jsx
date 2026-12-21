import React, { useState } from 'react';
import {
  Package,
  Heart,
  MapPin,
  Gift,
  Headphones,
  Settings,
  LogOut,
  ChevronRight,
  ShieldCheck,
  Mail,
  Lock,
  Phone,
  User as UserIcon,
  Eye,
  EyeOff,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useShop } from '../context/ShopContext';

export default function AccountView() {
  const {
    user,
    authLoading,
    userOrders,
    coupons,
    storeSettings,
    setCurrentView,
    postAuthView,
    setPostAuthView,
    wishlist,
    showToast,
    registerUser,
    loginUser,
    logoutUser,
    deleteAccount,
    requestPasswordReset,
    confirmPasswordReset,
    updateUserProfile,
  } = useShop();

  // Auth view state when signed out: 'signin' | 'register' | 'forgot'
  const [authMode, setAuthMode] = useState('signin');
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError('');
    setIsDeleting(true);
    const result = await deleteAccount(deletePassword);
    setIsDeleting(false);
    if (!result.success) {
      setDeleteError(result.error);
      return;
    }
    setDeletePassword('');
    setShowDeleteAccount(false);
  };
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');

  // Sign In fields
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPass, setShowSignInPass] = useState(false);

  // Register fields (email + password compulsory; mobile + name optional)
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  // Forgot Password fields (email-only)
  const [forgotStep, setForgotStep] = useState(1); // 1 = enter email, 2 = enter 6-digit code + new password
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotCode, setForgotCode] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotNewPass, setShowForgotNewPass] = useState(false);
  const [showForgotConfirmPass, setShowForgotConfirmPass] = useState(false);
  const [forgotInfo, setForgotInfo] = useState('');

  // Signed-in UI state
  const [activeSection, setActiveSection] = useState(null); // 'orders' | 'settings' | null
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');

  const activeCoupons = (coupons || []).filter((c) => c.is_active);

  const switchAuthMode = (nextMode) => {
    setAuthError('');
    setAuthSuccess('');
    if (nextMode === 'forgot') {
      setForgotStep(1);
      setForgotCode('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setForgotInfo('');
      if (signInEmail && !forgotEmail) {
        setForgotEmail(signInEmail);
      }
    }
    setAuthMode(nextMode);
  };

  const handleSignInSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    if (!signInEmail.trim() || !signInPassword) {
      setAuthError('Please enter your registered email address and password.');
      return;
    }
    setIsSubmitting(true);
    const res = await loginUser({ email: signInEmail, password: signInPassword });
    setIsSubmitting(false);
    if (!res.ok) {
      setAuthError(res.error || 'Invalid email or password');
    } else {
      setSignInPassword('');
      if (postAuthView) {
        const nextView = postAuthView;
        setPostAuthView(null);
        setCurrentView(nextView);
      }
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    if (!regEmail.trim()) {
      setAuthError('Email address is compulsory to create an account.');
      return;
    }
    if (regPassword.length < 6) {
      setAuthError('Password must be at least 6 characters long.');
      return;
    }
    setIsSubmitting(true);
    const res = await registerUser({
      email: regEmail,
      password: regPassword,
      phone: regPhone,
      name: regName,
    });
    setIsSubmitting(false);
    if (!res.ok) {
      setAuthError(res.error || 'Could not create account');
    } else {
      setRegPassword('');
      if (postAuthView) {
        const nextView = postAuthView;
        setPostAuthView(null);
        setCurrentView(nextView);
      }
    }
  };

  const handleForgotStep1Submit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setForgotInfo('');
    if (!forgotEmail.trim()) {
      setAuthError('Please enter the registered email address for your account.');
      return;
    }
    setIsSubmitting(true);
    const res = await requestPasswordReset(forgotEmail);
    setIsSubmitting(false);
    if (!res.ok) {
      setAuthError(res.data?.error || 'Could not start password reset.');
      return;
    }
    setForgotEmail(res.data?.email || forgotEmail.trim().toLowerCase());
    setForgotInfo(
      res.data?.message || 'A 6-digit reset code has been sent to your registered email address.'
    );
    setForgotStep(2);
  };

  const handleForgotStep2Submit = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (!/^\d{6}$/.test(forgotCode.trim())) {
      setAuthError('Please enter the 6-digit verification code sent to your email.');
      return;
    }
    if (forgotNewPassword.length < 6) {
      setAuthError('New password must be at least 6 characters long.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    const res = await confirmPasswordReset({
      email: forgotEmail,
      code: forgotCode.trim(),
      newPassword: forgotNewPassword,
    });
    setIsSubmitting(false);
    if (!res.ok) {
      setAuthError(res.data?.error || 'Invalid or expired reset code');
      return;
    }

    setSignInEmail(forgotEmail);
    setSignInPassword('');
    setAuthMode('signin');
    setForgotStep(1);
    setForgotCode('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setAuthSuccess('Password updated! Sign in using your registered email and new password.');
    showToast('Password reset successful');
  };

  const openProfileSettings = () => {
    setProfileName(user?.name || '');
    setProfilePhone(user?.phone || '');
    setProfileError('');
    setActiveSection('settings');
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileSaving(true);
    const res = await updateUserProfile({ name: profileName, phone: profilePhone });
    setProfileSaving(false);
    if (!res.ok) {
      setProfileError(res.error || 'Could not update profile');
    } else {
      setActiveSection(null);
    }
  };

  if (authLoading) {
    return (
      <div className="pb-24 md:pb-16 max-w-md mx-auto px-4 pt-10">
        <div className="bg-white rounded-3xl p-8 border border-warm-cream text-center space-y-3 shadow-soft">
          <div className="w-10 h-10 rounded-full border-2 border-burgundy border-t-transparent animate-spin mx-auto" />
          <p className="text-xs text-rustic uppercase tracking-[0.2em]">Loading your account...</p>
        </div>
      </div>
    );
  }

  // Signed-out Auth Screens
  if (!user) {
    const inputClass =
      'w-full bg-butter/60 border border-warm-cream rounded-xl pl-10 pr-10 py-3 text-sm text-stone-charcoal placeholder:text-rustic/60 outline-none focus:border-burgundy focus:bg-white transition';

    return (
      <div className="pb-24 md:pb-16 max-w-md mx-auto px-4 sm:px-6 pt-5 space-y-5">
        <div className="rounded-3xl burgundy-gradient text-white p-6 shadow-card relative overflow-hidden">
          <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-white/5 pointer-events-none" />
          <div className="relative z-10 space-y-1">
            <span className="text-[10px] uppercase tracking-[0.22em] text-golden block">
              SMOL Fine Jewellery
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight">
              {authMode === 'signin' && 'Welcome Back'}
              {authMode === 'register' && 'Create Your Account'}
              {authMode === 'forgot' && 'Reset Password'}
            </h1>
            <p className="text-xs text-soft-cream/85">
              {authMode === 'signin' && 'Sign in with your email and password to view orders.'}
              {authMode === 'register' && 'Email and password are required. Mobile number is optional.'}
              {authMode === 'forgot' &&
                'Only the email address you registered with can reset your password.'}
            </p>
          </div>
        </div>

        {postAuthView === 'checkout' && (
          <div className="p-3.5 rounded-2xl bg-butter border border-warm-cream text-xs text-stone-charcoal text-center font-medium">
            Sign in or create an account to complete your order — you&apos;ll be taken straight to checkout.
          </div>
        )}

        {/* Mode Switch Tabs */}
        {authMode !== 'forgot' && (
          <div className="grid grid-cols-2 bg-butter/80 p-1 rounded-2xl border border-warm-cream">
            <button
              type="button"
              onClick={() => switchAuthMode('signin')}
              className={`py-2.5 rounded-xl text-xs font-semibold uppercase tracking-[0.15em] transition ${
                authMode === 'signin'
                  ? 'bg-burgundy text-white shadow-xs'
                  : 'text-rustic hover:text-stone-charcoal'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchAuthMode('register')}
              className={`py-2.5 rounded-xl text-xs font-semibold uppercase tracking-[0.15em] transition ${
                authMode === 'register'
                  ? 'bg-burgundy text-white shadow-xs'
                  : 'text-rustic hover:text-stone-charcoal'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-warm-cream shadow-soft space-y-4">
          {authError && (
            <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {authSuccess && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authSuccess}</span>
            </div>
          )}

          {/* SIGN IN FORM */}
          {authMode === 'signin' && (
            <form onSubmit={handleSignInSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic mb-1.5">
                  Email Address <span className="text-burgundy">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-rustic/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic">
                    Password <span className="text-burgundy">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => switchAuthMode('forgot')}
                    className="text-[11px] font-semibold text-burgundy hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-rustic/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showSignInPass ? 'text' : 'password'}
                    required
                    value={signInPassword}
                    onChange={(e) => setSignInPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignInPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-rustic hover:text-burgundy"
                    aria-label={showSignInPass ? 'Hide password' : 'Show password'}
                  >
                    {showSignInPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-2xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-semibold uppercase tracking-[0.2em] transition disabled:opacity-60"
              >
                {isSubmitting ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          )}

          {/* CREATE ACCOUNT FORM */}
          {authMode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic">
                    Email Address <span className="text-burgundy">*</span>
                  </label>
                  <span className="text-[10px] font-semibold text-burgundy uppercase tracking-wider">
                    Required
                  </span>
                </div>
                <div className="relative">
                  <Mail className="w-4 h-4 text-rustic/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic">
                    Mobile Number
                  </label>
                  <span className="text-[10px] font-medium text-rustic/80 uppercase tracking-wider">
                    Optional
                  </span>
                </div>
                <div className="relative">
                  <Phone className="w-4 h-4 text-rustic/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="+91 98765 43210 (optional)"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic">
                    Password <span className="text-burgundy">*</span>
                  </label>
                  <span className="text-[10px] font-semibold text-burgundy uppercase tracking-wider">
                    Min 6 chars
                  </span>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-rustic/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showRegPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create a password"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-rustic hover:text-burgundy"
                    aria-label={showRegPass ? 'Hide password' : 'Show password'}
                  >
                    {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic">
                    Full Name
                  </label>
                  <span className="text-[10px] font-medium text-rustic/80 uppercase tracking-wider">
                    Optional
                  </span>
                </div>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-rustic/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Your name (optional)"
                    className={inputClass}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-2xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-semibold uppercase tracking-[0.2em] transition disabled:opacity-60"
              >
                {isSubmitting ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>
          )}

          {/* FORGOT PASSWORD FORM (EMAIL ONLY) */}
          {authMode === 'forgot' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => switchAuthMode('signin')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rustic hover:text-burgundy"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>

              {forgotStep === 1 ? (
                <form onSubmit={handleForgotStep1Submit} className="space-y-4">
                  <p className="text-xs text-rustic leading-relaxed">
                    Enter your registered account email address. Only an existing registered email
                    is accepted for password recovery.
                  </p>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic mb-1.5">
                      Registered Email Address <span className="text-burgundy">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-rustic/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="Enter your registered email"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3.5 rounded-2xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-semibold uppercase tracking-[0.2em] transition disabled:opacity-60"
                  >
                    {isSubmitting ? 'Verifying Email...' : 'Send Reset Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleForgotStep2Submit} className="space-y-4">
                  {forgotInfo && (
                    <div className="p-3 rounded-2xl bg-butter border border-warm-cream text-xs text-stone-charcoal">
                      {forgotInfo}
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic">
                        Registered Email
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotStep(1);
                          setAuthError('');
                        }}
                        className="text-[11px] font-semibold text-burgundy hover:underline"
                      >
                        Use a different email
                      </button>
                    </div>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-rustic/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        readOnly
                        value={forgotEmail}
                        className={`${inputClass} opacity-80 cursor-not-allowed`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic mb-1.5">
                      6-Digit Reset Code <span className="text-burgundy">*</span>
                    </label>
                    <div className="relative">
                      <ShieldCheck className="w-4 h-4 text-rustic/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={forgotCode}
                        onChange={(e) => setForgotCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-digit code"
                        className={`${inputClass} tracking-[0.25em] font-mono`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic mb-1.5">
                      New Password <span className="text-burgundy">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-rustic/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showForgotNewPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={forgotNewPassword}
                        onChange={(e) => setForgotNewPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotNewPass((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-rustic hover:text-burgundy"
                        aria-label={showForgotNewPass ? 'Hide password' : 'Show password'}
                      >
                        {showForgotNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic mb-1.5">
                      Confirm New Password <span className="text-burgundy">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-rustic/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showForgotConfirmPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={forgotConfirmPassword}
                        onChange={(e) => setForgotConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotConfirmPass((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-rustic hover:text-burgundy"
                        aria-label={showForgotConfirmPass ? 'Hide password' : 'Show password'}
                      >
                        {showForgotConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3.5 rounded-2xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-semibold uppercase tracking-[0.2em] transition disabled:opacity-60"
                  >
                    {isSubmitting ? 'Updating Password...' : 'Reset Password'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <div className="text-center pt-1 text-[11px] text-rustic flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-golden" />
          <span>SMOL Fine Jewellery • Secure Customer Account</span>
        </div>
      </div>
    );
  }

  // Signed-in Profile & Orders View
  const displayName = user.name || user.email.split('@')[0];
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || 'S';

  const menuItems = [
    {
      id: 'orders',
      title: 'My Orders',
      subtitle: `${userOrders.length} ${userOrders.length === 1 ? 'order' : 'orders'} placed`,
      icon: Package,
      action: () => setActiveSection((prev) => (prev === 'orders' ? null : 'orders')),
    },
    {
      id: 'wishlist',
      title: 'My Wishlist',
      subtitle: `${wishlist.length} saved items`,
      icon: Heart,
      action: () => setCurrentView('wishlist'),
    },
    {
      id: 'addresses',
      title: 'Checkout & Delivery',
      subtitle: 'Proceed to delivery details',
      icon: MapPin,
      action: () => setCurrentView('checkout'),
    },
    {
      id: 'offers',
      title: 'Offers & Coupons',
      subtitle: 'View available offers',
      icon: Gift,
      action: () =>
        showToast(
          activeCoupons.length > 0
            ? `Active coupon: ${activeCoupons.map((c) => c.code).join(', ')}`
            : 'No active coupon codes right now'
        ),
    },
    {
      id: 'support',
      title: 'Help & Support',
      subtitle: 'Get assistance',
      icon: Headphones,
      action: () =>
        showToast(`Support: ${storeSettings.support_email || 'support@smolshop.in'}`),
    },
    {
      id: 'settings',
      title: 'Profile Settings',
      subtitle: 'Update name & optional mobile number',
      icon: Settings,
      action: () =>
        activeSection === 'settings' ? setActiveSection(null) : openProfileSettings(),
    },
  ];

  return (
    <div className="pb-24 md:pb-16 max-w-xl mx-auto px-4 sm:px-6 pt-3 space-y-5">
      {/* Profile Header Card */}
      <div className="rounded-3xl burgundy-gradient text-white p-5 sm:p-6 shadow-card relative overflow-hidden">
        <div className="absolute -top-12 -right-12 w-36 h-36 rounded-full bg-white/5 pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-28 h-28 rounded-full bg-golden/10 pointer-events-none" />

        <div className="flex items-center justify-between relative z-10">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-full bg-white/15 border-2 border-golden/60 flex items-center justify-center shrink-0 font-serif text-xl tracking-wide text-white">
              {initials}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-[0.2em] text-soft-cream/75 block">
                Welcome back
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-normal text-white tracking-tight truncate">
                Hello, <span className="italic">{displayName}</span>
              </h2>
              <p className="text-xs text-golden/90 font-medium truncate">{user.email}</p>
              {user.phone && (
                <p className="text-[11px] text-soft-cream/80 mt-0.5">{user.phone}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={openProfileSettings}
            className="text-white/60 hover:text-white transition shrink-0"
            aria-label="Edit profile"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Orders Drawer */}
      {activeSection === 'orders' && (
        <div className="bg-white rounded-3xl p-5 border border-warm-cream/80 shadow-soft space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-warm-cream">
            <h3 className="font-serif text-base font-bold text-stone-charcoal">My Orders</h3>
            <button
              onClick={() => setActiveSection(null)}
              className="text-xs text-burgundy font-semibold"
            >
              Close
            </button>
          </div>
          {userOrders.length === 0 ? (
            <p className="text-xs text-rustic py-4 text-center">
              No orders placed under this account yet.
            </p>
          ) : (
            userOrders.map((order) => (
              <div
                key={order.id}
                className="p-3 bg-butter/30 rounded-2xl border border-warm-cream flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-stone-charcoal">{order.id}</span>
                  <p className="text-[11px] text-rustic">
                    {order.created_at ? String(order.created_at).slice(0, 10) : ''} •{' '}
                    {Array.isArray(order.items) ? order.items.length : 1} Items
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-bold text-stone-charcoal">
                    ₹{Number(order.total || 0).toLocaleString('en-IN')}
                  </span>
                  <span className="block text-[10px] text-green-700 font-semibold">
                    {order.status}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Profile Settings Drawer */}
      {activeSection === 'settings' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-3xl p-5 border border-warm-cream/80 shadow-soft space-y-4"
        >
          <div className="flex items-center justify-between pb-2 border-b border-warm-cream">
            <h3 className="font-serif text-base font-bold text-stone-charcoal">Profile Settings</h3>
            <button
              type="button"
              onClick={() => setActiveSection(null)}
              className="text-xs text-burgundy font-semibold"
            >
              Close
            </button>
          </div>

          {profileError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              {profileError}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic mb-1">
              Registered Email (Read-only)
            </label>
            <input
              type="email"
              readOnly
              value={user.email}
              className="w-full bg-butter/40 border border-warm-cream rounded-xl px-3.5 py-2.5 text-sm text-rustic cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder="Your name"
              className="w-full bg-butter/60 border border-warm-cream rounded-xl px-3.5 py-2.5 text-sm text-stone-charcoal outline-none focus:border-burgundy focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-rustic mb-1">
              Mobile Number (Optional)
            </label>
            <input
              type="tel"
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              placeholder="+91 98765 43210 (optional)"
              className="w-full bg-butter/60 border border-warm-cream rounded-xl px-3.5 py-2.5 text-sm text-stone-charcoal outline-none focus:border-burgundy focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={profileSaving}
            className="w-full py-3 rounded-2xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-semibold uppercase tracking-[0.18em] transition disabled:opacity-60"
          >
            {profileSaving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      )}

      {/* Menu Options List */}
      <div className="bg-white rounded-3xl p-2 border border-warm-cream/80 shadow-soft divide-y divide-warm-cream/50">
        {menuItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={item.action}
              className="w-full flex items-center justify-between p-3.5 sm:p-4 hover:bg-butter/40 rounded-2xl transition text-left group"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-butter/60 border border-warm-cream/60 flex items-center justify-center text-burgundy group-hover:bg-burgundy group-hover:text-white transition">
                  <Icon className="w-5 h-5 transition-colors" strokeWidth={1.7} />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-stone-charcoal group-hover:text-burgundy transition-colors">
                    {item.title}
                  </h4>
                  <p className="text-xs text-rustic">{item.subtitle}</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-rustic group-hover:text-burgundy transition-transform group-hover:translate-x-0.5" />
            </button>
          );
        })}
      </div>

      {/* Logout Action */}
      <div className="pt-2">
        <button
          onClick={() => {
            setAuthMode('signin');
            setRegPassword('');
            logoutUser();
          }}
          className="w-full py-3.5 px-6 rounded-2xl border border-warm-cream bg-white hover:bg-butter/40 text-stone-charcoal font-semibold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition shadow-soft"
        >
          <LogOut className="w-4 h-4 text-rustic" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Delete account */}
      <div className="rounded-2xl border border-warm-cream bg-white p-4 text-xs text-rustic space-y-3">
        {!showDeleteAccount ? (
          <button
            type="button"
            onClick={() => setShowDeleteAccount(true)}
            className="w-full text-center font-semibold text-burgundy underline underline-offset-2"
          >
            Delete my account
          </button>
        ) : (
          <form onSubmit={handleDeleteAccount} className="space-y-3">
            <p className="text-stone-charcoal font-semibold">Delete your SMOL account?</p>
            <p>
              Your login, saved details and reviews will be removed permanently. Past orders are
              kept for tax records, but your name, email and phone are erased from them. This
              cannot be undone.
            </p>
            <label className="block">
              <span className="block mb-1 font-semibold text-stone-charcoal">Enter your password to confirm</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                className="w-full rounded-xl border border-warm-cream px-3 py-2.5 text-sm outline-none focus:border-burgundy"
              />
            </label>
            {deleteError && (
              <p role="alert" className="text-burgundy font-semibold">
                {deleteError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteAccount(false);
                  setDeletePassword('');
                  setDeleteError('');
                }}
                className="flex-1 py-2.5 rounded-full border border-warm-cream font-semibold text-stone-charcoal"
              >
                Keep account
              </button>
              <button
                type="submit"
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-full bg-burgundy text-white font-semibold disabled:opacity-60"
              >
                {isDeleting ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Certified declaration */}
      <div className="text-center pt-2 text-[11px] text-rustic flex items-center justify-center gap-1.5">
        <ShieldCheck className="w-4 h-4 text-golden" />
        <span>SMOL Fine Jewellery Member • Authenticity Assured</span>
      </div>
    </div>
  );
}
