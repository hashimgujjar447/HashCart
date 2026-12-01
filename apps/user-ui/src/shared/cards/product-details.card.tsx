'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  X,
  Star,
  MapPin,
  MessageSquare,
  ShoppingBag,
  Heart,
  ArrowRight,
} from 'lucide-react';
import { useStore } from '@/store';
import { useUser } from '@/hooks/useUser';
import { useLocationTracking } from '@/hooks/useLocation';
import { useDevice } from '@/hooks/useDevice';
import { sendKafkaEvent } from '@/actions/track-user';
import LoginRequiredModal from '@/shared/components/modals/login-required-modal';

interface ProductDetailsCardProps {
  data: any;
  setOpen: (open: boolean) => void;
}

const ProductDetailsCard: React.FC<ProductDetailsCardProps> = ({
  data,
  setOpen,
}) => {
  const [mounted, setMounted] = useState(false);
  const [selectedImage, setSelectedImage] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [selectedSize, setSelectedSize] = useState<string>(
    data?.sizes && data.sizes.length > 0 ? data.sizes[0] : '',
  );
  const [showLoginModal, setShowLoginModal] = useState<boolean>(false);

  const { user } = useUser();
  const location = useLocationTracking();
  const deviceInfo = useDevice();

  const { wishlist, addToCart, addToWishlist, removeFromWishlist } = useStore();
  const isWishlist = wishlist?.some((item) => item.id === data?.id);

  // Client mount flag for bulletproof React Portal
  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  // Lock body scroll and listen for Escape key while modal is open
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [setOpen]);

  // Kafka view tracking
  useEffect(() => {
    if (data?.id) {
      sendKafkaEvent({
        userId: user?.id,
        productId: data.id,
        shopId: data.shopId || data.shop?.id || '',
        action: 'product_view',
        device: deviceInfo || '',
        country: location?.country || '',
        city: location?.city || '',
      });
    }
  }, [data?.id, user?.id, deviceInfo, location?.country]);

  const images =
    data?.images && data.images.length > 0
      ? data.images
      : [{ url: '/placeholder-product.png' }];

  const activeImageUrl =
    images[selectedImage]?.url || images[0]?.url || '/placeholder-product.png';

  const shopAvatar =
    data?.shop?.avatar?.url ||
    data?.shop?.avatar ||
    'https://api.dicebear.com/7.x/bottts/svg?seed=shop';

  const handleWishlist = () => {
    if (isWishlist) {
      removeFromWishlist(data?.id, user, location, deviceInfo);
    } else if (data) {
      addToWishlist(
        {
          id: data.id,
          title: data.title,
          price: data.sale_price,
          image: activeImageUrl,
          shopId: data.shopId || data.shop?.id || '',
        },
        user,
        location,
        deviceInfo,
      );
    }
  };

  const handleAddToCart = () => {
    if (data) {
      if (!user) {
        setShowLoginModal(true);
        return;
      }
      addToCart(
        {
          id: data.id,
          title: data.title,
          price: data.sale_price,
          image: activeImageUrl,
          quantity,
          shopId: data.shopId || data.shop?.id || '',
        },
        user,
        location,
        deviceInfo,
      );
      setOpen(false);
    }
  };

  if (!mounted) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[99999] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto font-poppins"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-4xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl relative overflow-hidden flex flex-col my-auto border border-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Floating Close Button */}
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute top-3 right-3 sm:top-5 sm:right-5 z-30 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 flex items-center justify-center transition-all cursor-pointer shadow-xs active:scale-95"
          aria-label="Close Quick View"
        >
          <X size={18} />
        </button>

        {/* Scrollable Content Container */}
        <div className="overflow-y-auto flex-1 p-4 sm:p-6 md:p-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-8 items-start">
            {/* Left Column: Product Gallery */}
            <div className="w-full flex flex-col items-center">
              <div className="w-full h-[220px] sm:h-[300px] md:h-[340px] bg-slate-50/80 rounded-2xl p-4 flex items-center justify-center border border-slate-100 relative group overflow-hidden">
                <img
                  src={activeImageUrl}
                  alt={data?.title || 'Product'}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/placeholder-product.png';
                  }}
                  className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                />
              </div>

              {images.length > 1 && (
                <div className="flex items-center gap-2 mt-3 overflow-x-auto max-w-full pb-1 w-full justify-start sm:justify-center">
                  {images.map((img: any, index: number) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setSelectedImage(index)}
                      className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl border-2 p-1 cursor-pointer flex items-center justify-center bg-white shrink-0 transition-all ${
                        selectedImage === index
                          ? 'border-blue-600 shadow-sm ring-2 ring-blue-100'
                          : 'border-slate-200 hover:border-slate-300 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={img?.url || '/placeholder-product.png'}
                        alt=""
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/placeholder-product.png';
                        }}
                        className="w-full h-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Column: Product Details & Purchase Actions */}
            <div className="w-full flex flex-col justify-between">
              {/* Shop / Merchant Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3 min-w-0 pr-8 sm:pr-0">
                  <img
                    src={shopAvatar}
                    alt={data?.shop?.name || 'Seller'}
                    className="w-11 h-11 rounded-full object-cover bg-purple-100 border border-purple-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <h4 className="font-bold text-sm sm:text-base text-slate-900 leading-tight truncate">
                      {data?.shop?.name || 'HashCart Verified Seller'}
                    </h4>
                    <div className="flex items-center gap-1 my-0.5">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            size={12}
                            className={`${
                              star <=
                              Math.round(
                                data?.shop?.ratings ?? data?.ratings ?? 0,
                              )
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] text-slate-500 font-medium">
                        (
                        {(
                          data?.shop?.ratings ??
                          data?.ratings ??
                          0
                        ).toFixed(1)}
                        )
                      </span>
                    </div>
                    {data?.shop?.address && (
                      <div className="flex items-center text-[11px] text-slate-400 gap-1 truncate">
                        <MapPin size={11} className="shrink-0" />
                        <span className="truncate">{data.shop.address}</span>
                      </div>
                    )}
                  </div>
                </div>

                <Link
                  href={`/inbox?shopId=${data?.shopId || data?.shop?.id || ''}`}
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer shrink-0 w-full sm:w-auto"
                >
                  <MessageSquare size={14} />
                  <span>Chat with Seller</span>
                </Link>
              </div>

              {/* Title & Description */}
              <div className="mt-4">
                <Link
                  href={`/product/${data?.slug || data?.id}`}
                  onClick={() => setOpen(false)}
                  className="group inline-block"
                >
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 group-hover:text-blue-600 transition-colors tracking-tight leading-snug">
                    {data?.title}
                  </h2>
                </Link>

                <p className="text-slate-600 text-xs sm:text-sm mt-1.5 leading-relaxed line-clamp-3">
                  {data?.description ||
                    data?.detailedDescription ||
                    'Premium quality authentic product with merchant warranty.'}
                </p>
              </div>

              {/* Sizes Selection */}
              {data?.sizes && data.sizes.length > 0 && (
                <div className="mt-4">
                  <span className="text-xs font-bold text-slate-700 block mb-1.5">
                    Select Size:
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {data.sizes.map((size: string, idx: number) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedSize(size)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition-all cursor-pointer ${
                          selectedSize === size
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Colors Available */}
              {data?.colors && data.colors.length > 0 && (
                <div className="mt-3">
                  <span className="text-xs font-bold text-slate-700 block mb-1.5">
                    Colors Available:
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {data.colors.map((color: string, idx: number) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-medium text-slate-700"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-slate-300"
                          style={{ backgroundColor: color }}
                        />
                        <span>{color}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Price & Stock Status */}
              <div className="flex items-baseline justify-between gap-3 mt-4 pt-4 border-t border-slate-100">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                    ${data?.sale_price}
                  </span>
                  {data?.regular_price &&
                    data.regular_price > data.sale_price && (
                      <span className="text-sm sm:text-base text-rose-500 line-through font-medium">
                        ${data.regular_price}
                      </span>
                    )}
                </div>

                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    data?.stock && data.stock > 0
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                      : 'bg-rose-50 text-rose-700 border border-rose-200/60'
                  }`}
                >
                  {data?.stock && data.stock > 0
                    ? `${data.stock} in stock`
                    : 'Out of Stock'}
                </span>
              </div>

              {/* Purchase Controls Row */}
              <div className="flex items-center gap-2.5 sm:gap-3 mt-4 flex-wrap sm:flex-nowrap">
                {/* Stepper */}
                <div className="inline-flex items-center border border-slate-200 rounded-xl bg-white overflow-hidden shadow-xs h-11 sm:h-12 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
                    className="px-3.5 h-full hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer text-base font-bold flex items-center justify-center"
                    aria-label="Decrease quantity"
                  >
                    -
                  </button>
                  <span className="px-3.5 text-xs sm:text-sm font-bold text-slate-900">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((prev) =>
                        data?.stock ? Math.min(data.stock, prev + 1) : prev + 1,
                      )
                    }
                    className="px-3.5 h-full hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer text-base font-bold flex items-center justify-center"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>

                {/* Add to Cart */}
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={!data?.stock || data.stock <= 0}
                  className="flex-1 h-11 sm:h-12 px-4 sm:px-6 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs disabled:cursor-not-allowed active:scale-[0.99]"
                >
                  <ShoppingBag size={17} />
                  <span className="whitespace-nowrap">Add to Cart</span>
                </button>

                {/* Wishlist */}
                <button
                  type="button"
                  onClick={handleWishlist}
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 flex items-center justify-center transition-all cursor-pointer shrink-0 active:scale-95 shadow-xs"
                  title={isWishlist ? 'Remove from Wishlist' : 'Add to Wishlist'}
                >
                  <Heart
                    size={19}
                    fill={isWishlist ? '#ef4444' : 'transparent'}
                    className={
                      isWishlist
                        ? 'text-red-500'
                        : 'text-slate-400 hover:text-red-500'
                    }
                  />
                </button>
              </div>

              {/* View Full Product Details Link */}
              <div className="pt-3 border-t border-slate-100 mt-4 text-center">
                <Link
                  href={`/product/${data?.slug || data?.id}`}
                  onClick={() => setOpen(false)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline inline-flex items-center gap-1.5"
                >
                  <span>View Full Product Details & Specifications</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      <LoginRequiredModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
      />
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default ProductDetailsCard;
