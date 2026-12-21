import React, { useState, useEffect, useRef } from 'react';
import {
  Heart,
  Star,
  ChevronLeft,
  ChevronRight,
  Plus,
  Minus,
  Share2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  X,
} from 'lucide-react';
import { useShop } from '../context/ShopContext';

export default function ProductDetailView() {
  const {
    selectedProduct,
    setCurrentView,
    setActiveCategory,
    addToCart,
    requireAuthForCheckout,
    toggleWishlist,
    isWishlisted,
    showToast,
  } = useShop();

  const product = selectedProduct;
  const wishlisted = isWishlisted(product.id);
  const images = product.images?.length ? product.images : [];
  const isOutOfStock =
    product.stockQuantity !== undefined && Number(product.stockQuantity) <= 0;

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [selectedSize, setSelectedSize] = useState(
    product.defaultSize || (product.sizes?.length ? product.sizes[0] : null)
  );
  const [quantity, setQuantity] = useState(1);

  const safeImageIndex = images.length > 0 ? activeImageIndex % images.length : 0;

  // Main gallery touch swipe
  const galleryTouchStartRef = useRef(null);
  const gallerySwipedRef = useRef(false);

  // Zoom lightbox state & gestures
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDraggingPan, setIsDraggingPan] = useState(false);

  const pinchStartRef = useRef(null);
  const lightboxSwipeStartRef = useRef(null);
  const panStartRef = useRef(null);
  const lastTapRef = useRef(0);

  const goToPrevImage = () => {
    if (images.length <= 1) return;
    setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const goToNextImage = () => {
    if (images.length <= 1) return;
    setActiveImageIndex((prev) => (prev + 1) % images.length);
  };

  const resetZoom = () => {
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
  };

  const openZoomModal = () => {
    resetZoom();
    setIsZoomOpen(true);
  };

  const closeZoomModal = () => {
    setIsZoomOpen(false);
    resetZoom();
  };

  const clampPan = (x, y, scale) => {
    const maxOffset = Math.max(0, (scale - 1) * 180);
    return {
      x: Math.max(-maxOffset, Math.min(maxOffset, x)),
      y: Math.max(-maxOffset, Math.min(maxOffset, y)),
    };
  };

  const adjustZoom = (delta) => {
    setZoomScale((prev) => {
      const next = Math.max(1, Math.min(3.5, Number((prev + delta).toFixed(2))));
      if (next <= 1) {
        setPanOffset({ x: 0, y: 0 });
      } else {
        setPanOffset((p) => clampPan(p.x, p.y, next));
      }
      return next;
    });
  };

  const toggleDoubleTapZoom = () => {
    if (zoomScale > 1.05) {
      resetZoom();
    } else {
      setZoomScale(2.5);
      setPanOffset({ x: 0, y: 0 });
    }
  };

  // Keyboard navigation in zoom lightbox
  useEffect(() => {
    if (!isZoomOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setIsZoomOpen(false);
        setZoomScale(1);
        setPanOffset({ x: 0, y: 0 });
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length);
        setZoomScale(1);
        setPanOffset({ x: 0, y: 0 });
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setActiveImageIndex((prev) => (prev + 1) % images.length);
        setZoomScale(1);
        setPanOffset({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isZoomOpen, images.length]);

  const handleBuyNow = () => {
    if (isOutOfStock) {
      showToast('This piece is currently out of stock');
      return;
    }
    addToCart(product, selectedSize, quantity);
    requireAuthForCheckout();
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: product.name,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(window.location.href);
      showToast('Link copied!');
    }
  };

  return (
    <div className="pb-28 md:pb-16 max-w-6xl mx-auto md:px-6 pt-2 md:pt-5 space-y-2.5 md:space-y-5 bg-white">
      {/* Breadcrumb Navigation */}
      <nav className="px-4 md:px-0 flex items-center gap-1.5 text-xs text-rustic">
        <button onClick={() => setCurrentView('home')} className="hover:text-burgundy transition">
          Home
        </button>
        <ChevronRight className="w-3 h-3 text-rustic/60" />
        <button
          onClick={() => setActiveCategory(product.category)}
          className="hover:text-burgundy transition capitalize"
        >
          {product.category}
        </button>
        <ChevronRight className="w-3 h-3 text-rustic/60" />
        <span className="font-semibold text-stone-charcoal truncate max-w-[180px]">
          {product.name}
        </span>
      </nav>

      {/* Open, Box-Free Product Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 md:gap-10 items-start">
        {/* Left Column: Edge-to-Edge Full-Bleed Gallery with Live Finger-Follow Swipe */}
        <div className="md:col-span-6">
          <div
            onClick={() => {
              if (gallerySwipedRef.current) return;
              openZoomModal();
            }}
            onTouchStart={(e) => {
              gallerySwipedRef.current = false;
              setIsSwiping(true);
              setDragOffsetX(0);
              galleryTouchStartRef.current = {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY,
                lockedAxis: null,
              };
            }}
            onTouchMove={(e) => {
              const start = galleryTouchStartRef.current;
              if (!start || images.length <= 1 || e.touches.length !== 1) return;
              const dx = e.touches[0].clientX - start.x;
              const dy = e.touches[0].clientY - start.y;
              if (!start.lockedAxis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
                start.lockedAxis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
              }
              if (start.lockedAxis === 'x') {
                setDragOffsetX(dx);
              }
            }}
            onTouchEnd={(e) => {
              const start = galleryTouchStartRef.current;
              galleryTouchStartRef.current = null;
              setIsSwiping(false);
              setDragOffsetX(0);
              if (!start || images.length <= 1) return;
              const dx = e.changedTouches[0].clientX - start.x;
              if (start.lockedAxis === 'x' && Math.abs(dx) > 40) {
                gallerySwipedRef.current = true;
                if (dx < 0) goToNextImage();
                else goToPrevImage();
                setTimeout(() => {
                  gallerySwipedRef.current = false;
                }, 250);
              }
            }}
            onTouchCancel={() => {
              galleryTouchStartRef.current = null;
              gallerySwipedRef.current = false;
              setIsSwiping(false);
              setDragOffsetX(0);
            }}
            className="relative aspect-[4/4.2] sm:aspect-square w-full md:rounded-2xl overflow-hidden bg-[#FAF6F0] touch-pan-y select-none cursor-zoom-in"
          >
            <div
              className={`flex w-full h-full ${isSwiping ? '' : 'transition-transform duration-300 ease-out'}`}
              style={{ transform: `translateX(calc(-${safeImageIndex * 100}% + ${dragOffsetX}px))` }}
            >
              {(images.length > 0 ? images : ['/assets/products/classic-solitaire.jpg']).map((img, idx) => (
                <div key={`${img}-${idx}`} className="w-full h-full shrink-0">
                  <img
                    src={img}
                    alt={`${product.name} ${idx + 1}`}
                    draggable={false}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Mobile Dot Indicators Below Full-Bleed Photo */}
          {images.length > 1 && (
            <div className="flex md:hidden items-center justify-center gap-1.5 pt-3">
              {images.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  aria-label={`View image ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    safeImageIndex === idx ? 'w-5 bg-burgundy' : 'w-1.5 bg-warm-cream'
                  }`}
                />
              ))}
            </div>
          )}

          {/* Desktop Thumbnails Strip Below Photo */}
          {images.length > 1 && (
            <div className="hidden md:flex items-center gap-2.5 mt-3 overflow-x-auto no-scrollbar">
              {images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  aria-label={`Show image ${idx + 1} of ${images.length}`}
                  aria-pressed={safeImageIndex === idx}
                  className={`w-16 h-16 rounded-xl overflow-hidden bg-[#FAF6F0] border-2 transition shrink-0 ${
                    safeImageIndex === idx
                      ? 'border-burgundy ring-2 ring-burgundy/20'
                      : 'border-warm-cream/60 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Clean Details with Inline Wishlist & Share */}
        <div className="md:col-span-6 px-4 md:px-0 pt-3 md:pt-0 flex flex-col justify-between space-y-4 sm:space-y-5">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] sm:text-[11px] font-medium tracking-[0.2em] uppercase text-rustic block">
                  {product.purity || '18K Yellow Gold Polish'}
                </span>
                <h1 className="font-serif text-3xl sm:text-4xl font-normal text-stone-charcoal tracking-tight mt-1">
                  {product.name}
                </h1>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                <button
                  type="button"
                  onClick={() => toggleWishlist(product.id)}
                  aria-label="Wishlist"
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition ${
                    wishlisted
                      ? 'bg-burgundy border-burgundy text-white shadow-xs'
                      : 'bg-white border-warm-cream text-rustic hover:text-burgundy hover:border-burgundy/40'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Share"
                  className="w-9 h-9 rounded-full bg-white border border-warm-cream text-rustic hover:text-stone-charcoal hover:border-stone-charcoal/30 flex items-center justify-center transition"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Rating */}
            <div className="flex items-center gap-2 mt-1.5">
              <div className="flex items-center text-golden">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-golden" />
                ))}
              </div>
              <span className="text-xs font-bold text-stone-charcoal">{product.rating}</span>
              <span className="text-xs text-rustic">({product.reviewsCount} Reviews)</span>
            </div>
          </div>

          {/* Price */}
          <div className="flex items-baseline gap-3 py-2 border-y border-warm-cream/60">
            <span className="font-serif text-2xl sm:text-3xl font-bold text-stone-charcoal">
              ₹{product.price.toLocaleString('en-IN')}
            </span>
            <span className="text-sm text-rustic line-through">
              ₹{product.originalPrice.toLocaleString('en-IN')}
            </span>
            <span className="text-xs font-bold text-burgundy bg-burgundy/10 px-2.5 py-0.5 rounded-full">
              {product.discountPercent}% OFF
            </span>
          </div>

          {/* Description */}
          {product.description && (
            <p className="text-xs sm:text-sm text-rustic leading-relaxed">{product.description}</p>
          )}

          {/* Ring Size Selection (If applicable) */}
          {product.sizes && product.sizes.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-stone-charcoal uppercase tracking-wider block">
                Select Size
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSelectedSize(s)}
                    className={`min-w-9 h-9 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center ${
                      selectedSize === s
                        ? 'bg-burgundy text-white shadow-sm'
                        : 'bg-butter/50 hover:bg-butter text-stone-charcoal border border-warm-cream/80'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity Stepper */}
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-stone-charcoal uppercase tracking-wider block">
              Quantity
            </span>
            <div className="inline-flex items-center bg-butter/60 border border-warm-cream/80 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-stone-charcoal hover:bg-white transition"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="w-8 text-center font-bold text-xs text-stone-charcoal">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-stone-charcoal hover:bg-white transition"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Primary Action Buttons (Desktop and Tablet) */}
          <div className="hidden sm:grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={() => {
                if (isOutOfStock) {
                  showToast('This piece is currently out of stock');
                  return;
                }
                addToCart(product, selectedSize, quantity);
              }}
              className="py-3 px-5 rounded-full border-2 border-burgundy text-burgundy font-semibold text-xs uppercase tracking-wider hover:bg-burgundy/5 transition disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isOutOfStock ? 'Out of Stock' : 'Add to Bag'}
            </button>
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleBuyNow}
              className="py-3 px-5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white font-semibold text-xs uppercase tracking-wider shadow-md transition disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isOutOfStock ? 'Out of Stock' : 'Buy Now'}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Action Bar */}
      <div className="sm:hidden fixed bottom-14 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-warm-cream p-3 px-4 shadow-floating">
        <div className="flex items-center gap-3 max-w-md mx-auto">
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => {
              if (isOutOfStock) {
                showToast('This piece is currently out of stock');
                return;
              }
              addToCart(product, selectedSize, quantity);
            }}
            className="flex-1 py-3 px-4 rounded-full border border-burgundy text-burgundy text-xs font-bold hover:bg-burgundy/5 transition uppercase tracking-wide disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {isOutOfStock ? 'Out of Stock' : 'Add to Bag'}
          </button>
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleBuyNow}
            className="flex-1 py-3 px-4 rounded-full bg-burgundy hover:bg-burgundy-hover text-white text-xs font-bold shadow-md transition uppercase tracking-wide disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {isOutOfStock ? 'Out of Stock' : 'Buy Now'}
          </button>
        </div>
      </div>

      {/* Full-Screen Interactive Image Zoom Lightbox */}
      {isZoomOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col select-none animate-in fade-in duration-150"
          role="dialog"
          aria-label="Product image zoom viewer"
        >
          {/* Top Toolbar */}
          <div className="flex items-center justify-between px-4 py-3 text-white border-b border-white/10">
            <span className="text-xs font-medium tracking-wider uppercase text-white/80">
              {images.length > 1 ? `Photo ${activeImageIndex + 1} / ${images.length}` : product.name}
            </span>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => adjustZoom(-0.5)}
                disabled={zoomScale <= 1}
                aria-label="Zoom out"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center transition"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono w-11 text-center text-white/90">
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => adjustZoom(0.5)}
                disabled={zoomScale >= 3.5}
                aria-label="Zoom in"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center transition"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {zoomScale > 1 && (
                <button
                  type="button"
                  onClick={resetZoom}
                  aria-label="Reset zoom"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={closeZoomModal}
                aria-label="Close zoom viewer"
                className="ml-1 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Center Pinch / Drag / Swipe Stage */}
          <div
            className={`relative flex-1 flex items-center justify-center overflow-hidden touch-none ${
              zoomScale > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
            }`}
            onDoubleClick={toggleDoubleTapZoom}
            onMouseDown={(e) => {
              if (zoomScale <= 1) return;
              e.preventDefault();
              setIsDraggingPan(true);
              panStartRef.current = {
                x: e.clientX - panOffset.x,
                y: e.clientY - panOffset.y,
              };
            }}
            onMouseMove={(e) => {
              if (!isDraggingPan || !panStartRef.current) return;
              setPanOffset(
                clampPan(
                  e.clientX - panStartRef.current.x,
                  e.clientY - panStartRef.current.y,
                  zoomScale
                )
              );
            }}
            onMouseUp={() => {
              setIsDraggingPan(false);
              panStartRef.current = null;
            }}
            onMouseLeave={() => {
              setIsDraggingPan(false);
              panStartRef.current = null;
            }}
            onTouchStart={(e) => {
              if (e.touches.length === 2) {
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                pinchStartRef.current = {
                  dist: Math.hypot(dx, dy),
                  scale: zoomScale,
                };
                lightboxSwipeStartRef.current = null;
                panStartRef.current = null;
                return;
              }

              if (e.touches.length === 1) {
                const now = Date.now();
                if (now - lastTapRef.current < 280) {
                  lastTapRef.current = 0;
                  toggleDoubleTapZoom();
                  return;
                }
                lastTapRef.current = now;

                if (zoomScale > 1) {
                  panStartRef.current = {
                    x: e.touches[0].clientX - panOffset.x,
                    y: e.touches[0].clientY - panOffset.y,
                  };
                  lightboxSwipeStartRef.current = null;
                } else {
                  lightboxSwipeStartRef.current = {
                    x: e.touches[0].clientX,
                    y: e.touches[0].clientY,
                  };
                  panStartRef.current = null;
                }
              }
            }}
            onTouchMove={(e) => {
              if (e.touches.length === 2 && pinchStartRef.current) {
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                const dist = Math.hypot(dx, dy);
                const ratio = dist / Math.max(1, pinchStartRef.current.dist);
                const nextScale = Math.max(
                  1,
                  Math.min(3.5, Number((pinchStartRef.current.scale * ratio).toFixed(2)))
                );
                setZoomScale(nextScale);
                if (nextScale <= 1) {
                  setPanOffset({ x: 0, y: 0 });
                } else {
                  setPanOffset((p) => clampPan(p.x, p.y, nextScale));
                }
                return;
              }

              if (e.touches.length === 1 && zoomScale > 1 && panStartRef.current) {
                setPanOffset(
                  clampPan(
                    e.touches[0].clientX - panStartRef.current.x,
                    e.touches[0].clientY - panStartRef.current.y,
                    zoomScale
                  )
                );
              }
            }}
            onTouchEnd={(e) => {
              if (pinchStartRef.current && e.touches.length < 2) {
                pinchStartRef.current = null;
              }
              panStartRef.current = null;

              const start = lightboxSwipeStartRef.current;
              if (start && zoomScale <= 1 && images.length > 1 && e.changedTouches.length > 0) {
                const dx = e.changedTouches[0].clientX - start.x;
                const dy = e.changedTouches[0].clientY - start.y;
                if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
                  if (dx < 0) goToNextImage();
                  else goToPrevImage();
                  resetZoom();
                }
              }
              lightboxSwipeStartRef.current = null;
            }}
          >
            {images.length > 1 && zoomScale <= 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToPrevImage();
                    resetZoom();
                  }}
                  aria-label="Previous image"
                  className="hidden sm:flex absolute left-4 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center transition"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToNextImage();
                    resetZoom();
                  }}
                  aria-label="Next image"
                  className="hidden sm:flex absolute right-4 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center transition"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            <img
              src={images[activeImageIndex] || images[0]}
              alt={product.name}
              draggable={false}
              onClick={() => {
                if (zoomScale === 1) toggleDoubleTapZoom();
              }}
              style={{
                transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
              }}
              className="max-h-[75vh] max-w-[92vw] object-contain transition-transform duration-100 ease-out"
            />
          </div>

          {/* Hint + Thumbnail Strip */}
          <div className="px-4 pb-4 pt-2 border-t border-white/10 flex flex-col items-center gap-2.5">
            <p className="text-[11px] text-white/60">
              Pinch or double-tap to zoom • Drag when zoomed • Swipe to switch photos
            </p>
            {images.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto max-w-full no-scrollbar">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setActiveImageIndex(idx);
                      resetZoom();
                    }}
                    aria-label={`Show image ${idx + 1} of ${images.length}`}
                    aria-pressed={activeImageIndex === idx}
                    className={`w-12 h-12 rounded-lg overflow-hidden border-2 shrink-0 transition ${
                      activeImageIndex === idx
                        ? 'border-golden opacity-100'
                        : 'border-white/20 opacity-55 hover:opacity-90'
                    }`}
                  >
                    <img src={img} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
