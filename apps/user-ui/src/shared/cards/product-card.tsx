'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart, Eye, ShoppingBag, Star, Clock } from 'lucide-react';
import ProductDetailsCard from './product-details.card';
import { useStore } from '@/store';
import { useUser } from '@/hooks/useUser';
import { useLocationTracking } from '@/hooks/useLocation';
import { useDevice } from '@/hooks/useDevice';
import LoginRequiredModal from '@/shared/components/modals/login-required-modal';

export interface ProductImage {
  id?: string;
  file_id?: string;
  url: string;
}

export interface Shop {
  id: string;
  name: string;
  category?: string;
  ratings?: number;
  avatar?: any;
  address?: string;
}

export interface Product {
  id: string;
  title: string;
  description?: string;
  slug: string;
  brand?: string | null;
  category?: string;
  subCategory?: string;
  regular_price?: number | null;
  sale_price: number;
  stock: number;
  sizes?: string[];
  colors?: string[];
  images: ProductImage[];
  sellerId?: string;
  shopId?: string | null;
  shop?: Shop | null;
  ratings?: number;
  totalSales?: number;
  starting_date?: string | Date | null;
  ending_date?: string | Date | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

interface ProductCardProps {
  data?: Product | any;
  product?: Product | any;
  isEvent?: boolean;
}

const ProductCard: React.FC<ProductCardProps> = ({
  data: dataProp,
  product: productProp,
  isEvent = false,
}) => {
  const product = dataProp || productProp;
  const [open, setOpen] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<string>('');
  const [showLoginModal, setShowLoginModal] = useState(false);

  const { user } = useUser();
  const location = useLocationTracking();
  const deviceInfo = useDevice();

  const addToCart = useStore((state: any) => state.addToCart);
  const addToWishlist = useStore((state: any) => state.addToWishlist);
  const removeFromCart = useStore((state: any) => state.removeFromCart);
  const removeFromWishlist = useStore((state: any) => state.removeFromWishlist);
  const wishlist = useStore((state: any) => state.wishlist);
  const isWishlisted = wishlist?.some((item: any) => item.id === product?.id);
  const cart = useStore((state: any) => state.cart);
  const isInCart = cart?.some((item: any) => item.id === product?.id);

  useEffect(() => {
    if (!isEvent || !product?.ending_date) {
      return;
    }

    const calculateTimeLeft = () => {
      const endTime = new Date(product.ending_date as string | Date).getTime();
      const now = Date.now();
      const diff = endTime - now;

      if (diff <= 0) {
        setTimeLeft('Expired');
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((diff / (1000 * 60)) % 60);
      setTimeLeft(`${days}d ${hours}h ${minutes}m left with this price`);
    };

    calculateTimeLeft();
    const interval = setInterval(calculateTimeLeft, 1000);

    return () => clearInterval(interval);
  }, [isEvent, product?.ending_date]);

  const imageUrl =
    product?.images && product.images.length > 0 && product.images[0]?.url
      ? product.images[0].url
      : '/placeholder-product.png';

  const handleWishlistToggle = () => {
    if (!product) return;
    if (isWishlisted) {
      removeFromWishlist(product.id, user, location, deviceInfo);
    } else {
      addToWishlist(
        {
          id: product.id,
          title: product.title,
          price: product.sale_price,
          image: imageUrl,
          quantity: 1,
          shopId: product.shopId || product.shop?.id || '',
        },
        user,
        location,
        deviceInfo,
      );
    }
  };

  const handleAddToCart = () => {
    if (!product) return;
    if (isInCart) {
      removeFromCart(product.id, user, location, deviceInfo);
    } else {
      if (!user) {
        setShowLoginModal(true);
        return;
      }
      addToCart(
        {
          id: product.id,
          title: product.title,
          price: product.sale_price,
          image: imageUrl,
          quantity: 1,
          shopId: product.shopId || product.shop?.id || '',
        },
        user,
        location,
        deviceInfo,
      );
    }
  };

  return (
    <>
      <div className="w-full max-w-md sm:max-w-none mx-auto bg-white rounded-2xl sm:rounded-3xl relative shadow-xs hover:shadow-xl transition-all duration-300 border border-slate-200/90 hover:border-blue-200 p-3.5 sm:p-4 flex flex-col justify-between group hover:-translate-y-1">
        {/* Image Container with Rounded Corners & Full-width presentation */}
        <div className="w-full h-[240px] sm:h-[220px] md:h-[240px] lg:h-[250px] xl:h-[260px] bg-slate-100/90 rounded-xl sm:rounded-2xl overflow-hidden relative">
          <Link
            href={`/product/${product?.slug || product?.id}`}
            className="w-full h-full block relative"
          >
            <img
              src={imageUrl}
              alt={product?.title || 'Product'}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = '/placeholder-product.png';
              }}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
            />
          </Link>

          {/* Badges Overlay */}
          <div className="absolute top-2.5 left-2.5 z-10 flex flex-col gap-1.5 pointer-events-none">
            {isEvent && (
              <span className="bg-rose-50 text-rose-700 border border-rose-200/80 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-xs">
                OFFER
              </span>
            )}
            {product?.stock <= 5 && (
              <span className="bg-amber-50 text-amber-700 border border-amber-200/80 text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
                Few Left
              </span>
            )}
          </div>

          {/* Floating Action Buttons */}
          <div className="flex flex-col gap-1.5 absolute top-2.5 right-2.5 z-10 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-all duration-200">
            <button
              type="button"
              onClick={handleWishlistToggle}
              className="w-8 h-8 rounded-full bg-white/95 backdrop-blur-md shadow-md border border-slate-100 flex items-center justify-center hover:scale-110 active:scale-95 transition-all cursor-pointer hover:bg-white"
              title="Wishlist"
            >
              <Heart
                size={15}
                fill={isWishlisted ? 'red' : 'transparent'}
                stroke={isWishlisted ? 'red' : '#64748B'}
                className="transition-colors"
              />
            </button>

            <button
              type="button"
              onClick={() => setOpen(!open)}
              className="w-8 h-8 rounded-full bg-white/95 backdrop-blur-md shadow-md border border-slate-100 flex items-center justify-center hover:scale-110 active:scale-95 transition-all cursor-pointer hover:bg-white text-slate-600 hover:text-slate-900"
              title="Quick view"
            >
              <Eye size={15} />
            </button>

            <button
              type="button"
              onClick={handleAddToCart}
              className={`w-8 h-8 rounded-full bg-white/95 backdrop-blur-md shadow-md border border-slate-100 flex items-center justify-center hover:scale-110 active:scale-95 transition-all cursor-pointer hover:bg-white ${
                isInCart
                  ? 'text-blue-600'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title={isInCart ? 'In cart' : 'Add to cart'}
            >
              <ShoppingBag size={15} />
            </button>
          </div>
        </div>

        {/* Content Section */}
        <div className="mt-3 flex-1 flex flex-col justify-between">
          <div>
            <Link href={product?.shop?.id ? `/shop/${product.shop.id}` : '#'}>
              <span className="text-slate-400 hover:text-blue-600 font-semibold text-[11px] truncate block transition-colors">
                {product?.shop?.name || 'Verified Merchant'}
              </span>
            </Link>

            <Link href={`/product/${product?.slug || product?.id}`}>
              <h4
                className="font-bold text-slate-900 text-sm mt-1 line-clamp-1 hover:text-blue-600 transition-colors"
                title={product?.title}
              >
                {product?.title}
              </h4>
            </Link>

            <div className="flex items-center gap-1.5 my-1.5">
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    size={12}
                    className={`w-3 h-3 ${
                      star <= Math.round(product?.ratings ?? 5)
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-200 fill-slate-100'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] text-slate-400 font-medium">
                ({product?.ratings ? Number(product.ratings).toFixed(1) : '5.0'}
                )
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 mt-2">
            <div className="flex items-baseline justify-between gap-1">
              <div className="flex items-baseline gap-1.5 truncate">
                <span className="font-black text-base sm:text-lg text-slate-900">
                  ${product?.sale_price}
                </span>
                {product?.regular_price &&
                product.regular_price > product.sale_price ? (
                  <span className="text-xs text-slate-400 line-through font-normal">
                    ${product.regular_price}
                  </span>
                ) : null}
              </div>
              <span className="text-xs font-semibold text-slate-400 shrink-0">
                {product?.totalSales || 0} sold
              </span>
            </div>

            {isEvent && timeLeft && (
              <div className="mt-2 text-[10px] text-rose-600 font-medium flex items-center gap-1 bg-rose-50/80 px-2 py-1 rounded-lg border border-rose-100">
                <Clock size={11} className="shrink-0" />
                <span className="truncate">{timeLeft}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {open && <ProductDetailsCard data={product} setOpen={setOpen} />}
      <LoginRequiredModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
      />
    </>
  );
};

export default ProductCard;
