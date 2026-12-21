import React, { useState } from 'react';
import {
  Trash2,
  Plus,
  Minus,
  Tag,
  ArrowRight,
  ShoppingBag,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { useShop } from '../context/ShopContext';

export default function CartView() {
  const {
    cart,
    updateCartQuantity,
    removeFromCart,
    cartCalculations,
    appliedCoupon,
    applyCouponCode,
    removeCoupon,
    coupons,
    setCurrentView,
    requireAuthForCheckout,
    setSelectedProduct,
  } = useShop();

  const [couponInput, setCouponInput] = useState('');
  const [showCouponModal, setShowCouponModal] = useState(false);

  const activeCoupons = (coupons || []).filter((c) => c.is_active);

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (couponInput.trim()) {
      const ok = await applyCouponCode(couponInput.trim());
      if (ok) {
        setCouponInput('');
        setShowCouponModal(false);
      }
    }
  };

  if (cart.length === 0) {
    return (
      <div className="pb-20 max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-20 h-20 rounded-full bg-butter mx-auto flex items-center justify-center text-burgundy shadow-sm">
          <ShoppingBag className="w-10 h-10" />
        </div>
        <h2 className="font-serif text-3xl sm:text-4xl font-normal text-stone-charcoal tracking-tight">
          Your Bag is <span className="italic">Empty</span>
        </h2>
        <p className="text-xs sm:text-sm text-rustic max-w-sm mx-auto">
          Explore our handcrafted gold jewellery collections and add timeless elegance to your bag.
        </p>
        <button
          onClick={() => setCurrentView('category')}
          className="mt-4 px-8 py-3 rounded-full bg-burgundy hover:bg-burgundy-hover text-white text-xs font-semibold tracking-wide shadow-md transition"
        >
          Explore Rings & Jewellery
        </button>
      </div>
    );
  }

  return (
    <div className="pb-28 md:pb-16 max-w-4xl mx-auto px-4 sm:px-6 pt-3 space-y-6">
      {/* 3-Step Checkout Progression Bar (Matches Image 1 & 2) */}
      <div className="bg-white/80 rounded-2xl p-3 sm:p-4 border border-warm-cream/80 shadow-soft">
        <div className="flex items-center justify-between max-w-sm mx-auto">
          {/* Step 1: Bag */}
          <div className="flex flex-col items-center">
            <div className="w-6 h-6 rounded-full bg-burgundy text-white text-xs font-bold flex items-center justify-center ring-4 ring-burgundy/20">
              1
            </div>
            <span className="text-[11px] font-bold text-burgundy mt-1">Your Bag</span>
          </div>

          <div className="flex-1 h-0.5 bg-warm-cream mx-2 mb-4" />

          {/* Step 2: Address */}
          <div className="flex flex-col items-center">
            <div className="w-6 h-6 rounded-full bg-butter border border-warm-cream text-rustic text-xs font-semibold flex items-center justify-center">
              2
            </div>
            <span className="text-[11px] text-rustic mt-1">Address</span>
          </div>

          <div className="flex-1 h-0.5 bg-warm-cream mx-2 mb-4" />

          {/* Step 3: Payment */}
          <div className="flex flex-col items-center">
            <div className="w-6 h-6 rounded-full bg-butter border border-warm-cream text-rustic text-xs font-semibold flex items-center justify-center">
              3
            </div>
            <span className="text-[11px] text-rustic mt-1">Payment</span>
          </div>
        </div>
      </div>

      <div className="flex items-baseline justify-between">
        <h1 className="font-serif text-3xl sm:text-4xl font-normal text-stone-charcoal tracking-tight">
          Your Bag <span className="italic text-rustic text-2xl">({cartCalculations.totalItems} {cartCalculations.totalItems === 1 ? 'Item' : 'Items'})</span>
        </h1>
        <button
          onClick={() => setCurrentView('category')}
          className="text-[11px] uppercase tracking-[0.18em] text-burgundy font-medium hover:underline"
        >
          + Continue Shopping
        </button>
      </div>

      {/* Main Container */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left Column: Items List */}
        <div className="md:col-span-7 space-y-3">
          {cart.map((item, idx) => (
            <div
              key={`${item.product.id}-${item.size}-${idx}`}
              className="bg-white rounded-2xl p-3.5 sm:p-4 border border-warm-cream/80 shadow-soft flex gap-3 sm:gap-4 items-center"
            >
              {/* Product Thumbnail */}
              <div
                onClick={() => setSelectedProduct(item.product)}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-butter/40 cursor-pointer shrink-0 border border-warm-cream/50"
              >
                <img
                  src={item.product.images[0]}
                  alt={item.product.name}
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Product Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between">
                  <div>
                    <h3
                      onClick={() => setSelectedProduct(item.product)}
                      className="font-serif text-sm sm:text-base font-semibold text-stone-charcoal truncate cursor-pointer hover:text-burgundy"
                    >
                      {item.product.name}
                    </h3>
                    {item.size && (
                      <p className="text-xs text-rustic mt-0.5">
                        Size: <span className="font-semibold text-stone-charcoal">{item.size}</span>
                      </p>
                    )}
                  </div>

                  {/* Remove Trash Button */}
                  <button
                    onClick={() => removeFromCart(item.product.id, item.size)}
                    className="p-1.5 text-rustic hover:text-burgundy hover:bg-butter/50 rounded-lg transition"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Pricing & Stepper */}
                <div className="flex items-center justify-between mt-3">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-sm sm:text-base font-bold text-stone-charcoal">
                      ₹{(item.product.price * item.quantity).toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-rustic line-through">
                      ₹{(item.product.originalPrice * item.quantity).toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] font-bold text-burgundy bg-burgundy/10 px-1.5 py-0.2 rounded">
                      {item.product.discountPercent}% OFF
                    </span>
                  </div>

                  {/* Quantity Stepper */}
                  <div className="flex items-center bg-butter/60 border border-warm-cream/80 rounded-xl p-0.5">
                    <button
                      onClick={() => updateCartQuantity(item.product.id, item.size, -1)}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-stone-charcoal hover:bg-white transition"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-7 text-center font-bold text-xs text-stone-charcoal">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => updateCartQuantity(item.product.id, item.size, 1)}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-stone-charcoal hover:bg-white transition"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}

          {/* Coupon Trigger Card (Matches Image 2 Screen 4) */}
          <div
            className="bg-white rounded-2xl p-3.5 px-4 border border-warm-cream/80 shadow-soft flex items-center justify-between cursor-pointer hover:border-burgundy/40 transition"
          >
            <button
              type="button"
              onClick={() => setShowCouponModal(true)}
              className="flex flex-1 items-center gap-2.5 text-left"
            >
              <Tag className="w-4 h-4 text-burgundy" />
              <div className="flex flex-col">
                <span className="text-xs sm:text-sm font-semibold text-stone-charcoal">
                  {appliedCoupon ? `Coupon Applied: ${appliedCoupon.code}` : 'Apply Coupon'}
                </span>
                {appliedCoupon ? (
                  <span className="text-[11px] text-green-700 font-medium">
                    Saving ₹{cartCalculations.discount.toLocaleString('en-IN')} on this order!
                  </span>
                ) : (
                  <span className="text-[11px] text-rustic">Have a promo code? Enter here</span>
                )}
              </div>
            </button>
            <div className="flex items-center gap-2">
              {appliedCoupon && (
                <button
                  type="button"
                  onClick={() => removeCoupon()}
                  className="text-xs text-burgundy underline font-medium"
                >
                  Remove
                </button>
              )}
              <ChevronRight className="w-4 h-4 text-rustic" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* Right Column: Order Summary (Matches Image 1 & 2) */}
        <div className="md:col-span-5 bg-white rounded-3xl p-5 sm:p-6 border border-warm-cream/80 shadow-card space-y-4">
          <h2 className="font-serif text-lg font-bold text-stone-charcoal pb-2 border-b border-warm-cream/60">
            Order Summary
          </h2>

          <div className="space-y-2.5 text-xs sm:text-sm">
            <div className="flex items-center justify-between text-stone-charcoal">
              <span>Subtotal</span>
              <span className="font-semibold">₹{cartCalculations.subtotal.toLocaleString('en-IN')}</span>
            </div>

            <div className="flex items-center justify-between text-burgundy">
              <span>Discount</span>
              <span className="font-semibold">- ₹{cartCalculations.discount.toLocaleString('en-IN')}</span>
            </div>

            <div className="flex items-center justify-between text-stone-charcoal">
              <span>Shipping</span>
              <span className="font-semibold text-green-700">
                {cartCalculations.shipping === 0 ? 'Free' : `₹${cartCalculations.shipping}`}
              </span>
            </div>

            <div className="pt-3 border-t border-warm-cream/80 flex items-baseline justify-between">
              <span className="font-serif text-base sm:text-lg font-bold text-stone-charcoal">Total</span>
              <span className="font-serif text-xl sm:text-2xl font-bold text-stone-charcoal">
                ₹{cartCalculations.total.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Desktop Checkout CTA */}
          <button
            onClick={requireAuthForCheckout}
            className="w-full py-3.5 px-6 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-semibold text-sm shadow-md transition flex items-center justify-center gap-2 group"
          >
            <span>Proceed to Checkout</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </button>

          {/* Security badge */}
          <div className="flex items-center justify-center gap-2 text-[11px] text-rustic pt-1">
            <ShieldCheck className="w-4 h-4 text-golden" />
            <span>100% Safe & Secure Checkout</span>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Checkout Bar (Matches Image 2 screen 4) */}
      <div className="md:hidden fixed bottom-14 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-warm-cream p-3 px-4 shadow-floating">
        <div className="max-w-md mx-auto">
          <button
            onClick={requireAuthForCheckout}
            className="w-full py-3 px-6 rounded-full bg-burgundy hover:bg-burgundy-hover text-white text-xs font-bold shadow-md transition flex items-center justify-center gap-2"
          >
            <span>Proceed to Checkout</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Coupon Modal */}
      {showCouponModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm bg-porcelain rounded-3xl p-5 shadow-2xl border border-warm-cream space-y-4">
            <h3 className="font-serif text-lg font-bold text-stone-charcoal">Apply Promo Coupon</h3>
            <form onSubmit={handleApplyCoupon} className="space-y-3">
              <input
                type="text"
                autoFocus
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Enter promo code"
                className="w-full bg-white border border-warm-cream rounded-2xl py-2.5 px-4 text-sm font-semibold tracking-wider text-stone-charcoal outline-none focus:border-burgundy"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowCouponModal(false)}
                  className="flex-1 py-2.5 rounded-full border border-warm-cream text-xs font-semibold text-rustic hover:bg-butter"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-burgundy text-white text-xs font-semibold hover:bg-burgundy-hover shadow-sm"
                >
                  Apply
                </button>
              </div>
            </form>

            {/* Available Coupons from Admin Database */}
            <div className="pt-2 border-t border-warm-cream/60 space-y-2">
              <span className="text-[11px] font-semibold text-rustic uppercase">Available Coupons</span>
              {activeCoupons.length === 0 ? (
                <p className="text-[11px] text-rustic">No active coupons available right now.</p>
              ) : (
                activeCoupons.map((cpn) => (
                  <div
                    key={cpn.id}
                    onClick={async () => {
                      const ok = await applyCouponCode(cpn.code);
                      if (ok) setShowCouponModal(false);
                    }}
                    className="p-2.5 bg-butter/60 hover:bg-butter rounded-xl border border-dashed border-burgundy/40 flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <span className="text-xs font-bold text-burgundy tracking-wider">{cpn.code}</span>
                      <p className="text-[10px] text-rustic">
                        {cpn.discount_type === 'percent'
                          ? `${cpn.discount_value}% OFF`
                          : `Save ₹${Number(cpn.discount_value).toLocaleString('en-IN')}`}
                        {Number(cpn.min_order) > 0 ? ` • Min order ₹${Number(cpn.min_order).toLocaleString('en-IN')}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-burgundy">Tap to apply</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
