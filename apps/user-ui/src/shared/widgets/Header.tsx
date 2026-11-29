'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import HeaderBottom from './header/header-bottom';
import MobileNavDrawer from './header/mobile-nav-drawer';
import NotificationBell from '@/shared/components/notifications/notification-bell';
import { useUser } from '@/hooks/useUser';
import { useUnreadChatCount } from '@/hooks/useUnreadChatCount';
import { useStore } from '@/store';
import axiosInstance from '@/utils/axiosInstance';
import {
  Search,
  X,
  ChevronRight,
  Loader2,
  Menu,
  Heart,
  ShoppingCart,
  User,
  MessageSquare,
} from 'lucide-react';

interface LiveSearchProduct {
  id: string;
  title: string;
  slug?: string;
  sale_price: number;
  regular_price?: number;
  category?: string;
  images?: { url: string }[];
}

const Header = () => {
  const { user, isLoading } = useUser();
  const unreadChatCount = useUnreadChatCount(user?.id);
  const { cart, wishList } = useStore();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [searchQuery, setSearchQuery] = useState(
    searchParams?.get('search') || '',
  );
  const [liveResults, setLiveResults] = useState<LiveSearchProduct[]>([]);
  const [totalLiveResults, setTotalLiveResults] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Sync searchQuery with URL searchParam if URL changes externally
  useEffect(() => {
    const currentParam = searchParams?.get('search') || '';
    if (currentParam !== searchQuery && !isOpen) {
      setSearchQuery(currentParam);
    }
  }, [searchParams]);

  // Click outside listener to close live search dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced live backend search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed || trimmed.length < 2) {
      setLiveResults([]);
      setIsOpen(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await axiosInstance.get(
          `/product/get-filtered-products?search=${encodeURIComponent(
            trimmed,
          )}&limit=6`,
        );
        setLiveResults(res.data?.products || []);
        setTotalLiveResults(res.data?.total || 0);
        setIsOpen(true);
      } catch (err) {
        console.error('Live search error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Handle Search Form Submit
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setIsOpen(false);
    if (trimmed) {
      router.push(`/products?search=${encodeURIComponent(trimmed)}`);
    } else {
      router.push('/products');
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setLiveResults([]);
    setIsOpen(false);
  };

  return (
    <>
      <header className="w-full bg-white border-b border-gray-100 shadow-xs sticky top-0 z-40 md:relative">
        {/* Main Header Container */}
        <div className="w-[92%] sm:w-[88%] max-w-7xl mx-auto py-2.5 sm:py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5 md:gap-6">
          {/* Top Bar for Mobile & Left Segment for Desktop */}
          <div className="flex items-center justify-between gap-3 w-full md:w-auto">
            {/* Mobile Hamburger Button */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="p-2 -ml-2 text-gray-700 hover:text-blue-600 hover:bg-gray-100 rounded-xl transition-colors md:hidden cursor-pointer"
              aria-label="Open mobile navigation"
            >
              <Menu size={22} />
            </button>

            {/* Brand Logo */}
            <Link href="/" className="flex items-center gap-1.5 shrink-0">
              <span className="font-poppins font-black text-lg sm:text-2xl tracking-tight text-gray-900">
                Hash<span className="text-blue-600">Cart</span>
              </span>
            </Link>

            {/* Mobile-Only Action Icons (Wishlist, Cart, Messages, Profile) */}
            <div className="flex items-center gap-0.5 sm:gap-1.5 md:hidden shrink-0">
              <Link
                href="/wishlist"
                className="p-1.5 sm:p-2 text-gray-700 hover:text-blue-600 rounded-full relative transition-colors"
                title="Wishlist"
              >
                <Heart size={19} />
                {wishList.length > 0 && (
                  <span className="absolute top-0.5 right-0.5 bg-red-500 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                    {wishList.length}
                  </span>
                )}
              </Link>

              <Link
                href="/cart"
                className="p-1.5 sm:p-2 text-gray-700 hover:text-blue-600 rounded-full relative transition-colors"
                title="Cart"
              >
                <ShoppingCart size={19} />
                {cart.length > 0 && (
                  <span className="absolute top-0.5 right-0.5 bg-blue-600 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                    {cart.length}
                  </span>
                )}
              </Link>

              <Link
                href="/inbox"
                className="p-1.5 sm:p-2 text-gray-700 hover:text-blue-600 rounded-full relative transition-colors"
                title="Messages"
              >
                <MessageSquare size={18} />
                {unreadChatCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 bg-indigo-600 text-white text-[9px] font-bold rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center">
                    {unreadChatCount > 9 ? '9+' : unreadChatCount}
                  </span>
                )}
              </Link>

              <NotificationBell user={user} compact />

              <Link
                href={user ? '/profile' : '/login'}
                className="p-1 text-gray-700 hover:text-blue-600 rounded-full transition-colors ml-0.5"
                title={user ? 'Profile' : 'Sign In'}
              >
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-600 overflow-hidden">
                  {user?.avatar?.url ? (
                    <img
                      src={user.avatar.url}
                      alt={user.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User size={16} />
                  )}
                </span>
              </Link>
            </div>
          </div>

          {/* Live Search Bar with Dropdown (Full width on mobile, max-w-2xl on desktop) */}
          <div ref={searchContainerRef} className="w-full md:flex-1 md:max-w-2xl relative">
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center w-full rounded-full border border-gray-200 bg-gray-50/70 hover:bg-white focus-within:bg-white focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100 transition-all duration-200 shadow-2xs"
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => {
                  if (searchQuery.trim().length >= 2) setIsOpen(true);
                }}
                placeholder="Search products, brands, categories..."
                className="w-full px-4 sm:px-5 py-2 sm:py-2.5 bg-transparent font-poppins text-xs sm:text-sm text-gray-800 placeholder-gray-400 outline-none"
              />

              {/* Clear Button */}
              {searchQuery && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="p-1 text-gray-400 hover:text-gray-600 transition-colors mr-1 cursor-pointer"
                  title="Clear search"
                >
                  <X size={15} />
                </button>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                className="mr-1.5 px-3.5 sm:px-4 py-1.5 sm:py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-full flex items-center justify-center transition-colors duration-200 cursor-pointer shadow-xs shrink-0"
                aria-label="Search"
              >
                <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </form>

            {/* ── Live Search Floating Dropdown ── */}
            {isOpen && searchQuery.trim().length >= 2 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-50 animate-in fade-in zoom-in-95">
                {isSearching ? (
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-center gap-2 py-3 text-xs text-slate-500">
                      <Loader2 size={16} className="animate-spin text-blue-600" />
                      <span>Searching products...</span>
                    </div>
                  </div>
                ) : liveResults.length > 0 ? (
                  <div>
                    <div className="px-4 py-2.5 bg-gray-50/80 border-b border-gray-100 flex items-center justify-between text-xs text-gray-500 font-medium">
                      <span>Products Found</span>
                      <span className="font-semibold text-blue-600">
                        {totalLiveResults} {totalLiveResults === 1 ? 'match' : 'matches'}
                      </span>
                    </div>

                    <div className="divide-y divide-gray-50 max-h-[340px] sm:max-h-[380px] overflow-y-auto scrollbar-thin">
                      {liveResults.map((item) => (
                        <Link
                          key={item.id}
                          href={`/product/${item.slug || item.id}`}
                          onClick={() => setIsOpen(false)}
                          className="flex items-center gap-3.5 p-3 hover:bg-blue-50/50 transition-colors group"
                        >
                          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                            <img
                              src={
                                item.images?.[0]?.url ||
                                '/placeholder-product.png'
                              }
                              alt={item.title}
                              className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="text-xs sm:text-sm font-semibold text-gray-800 truncate group-hover:text-blue-600 transition-colors">
                              {item.title}
                            </h4>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-xs font-bold text-slate-900">
                                ${item.sale_price}
                              </span>
                              {item.category && (
                                <span className="text-[10px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full font-medium">
                                  {item.category}
                                </span>
                              )}
                            </div>
                          </div>
                          <ChevronRight
                            size={15}
                            className="text-gray-300 group-hover:text-blue-600 transition-colors shrink-0"
                          />
                        </Link>
                      ))}
                    </div>

                    {/* View All Results Button */}
                    <Link
                      href={`/products?search=${encodeURIComponent(
                        searchQuery.trim(),
                      )}`}
                      onClick={() => setIsOpen(false)}
                      className="block py-3 px-4 bg-gray-50 hover:bg-blue-50 text-center text-xs font-bold text-blue-600 hover:text-blue-700 border-t border-gray-100 transition-colors"
                    >
                      View all {totalLiveResults} results for "{searchQuery}" →
                    </Link>
                  </div>
                ) : (
                  <div className="py-7 px-4 text-center">
                    <div className="w-10 h-10 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mx-auto mb-2">
                      <Search size={18} />
                    </div>
                    <p className="text-xs font-semibold text-gray-800">
                      No products found for "{searchQuery}"
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Try searching with another keyword or explore categories.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Desktop/Tablet Right Navigation Actions */}
          <div className="hidden md:flex items-center gap-3 shrink-0 font-poppins">
            {/* Wishlist */}
            <Link
              href="/wishlist"
              className="p-2 text-gray-600 hover:text-blue-600 hover:bg-gray-50 rounded-full transition-colors relative"
              title="Wishlist"
            >
              <Heart className="w-5 h-5" />
              {wishList.length > 0 && (
                <span className="absolute 1 top-1 right-1 bg-red-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                  {wishList.length}
                </span>
              )}
            </Link>

            {/* Cart */}
            <Link
              href="/cart"
              className="p-2 text-gray-600 hover:text-blue-600 hover:bg-gray-50 rounded-full transition-colors relative"
              title="Cart"
            >
              <ShoppingCart className="w-5 h-5" />
              {cart.length > 0 && (
                <span className="absolute 1 top-1 right-1 bg-blue-600 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                  {cart.length}
                </span>
              )}
            </Link>

            {/* Messages & Chat */}
            <Link
              href="/inbox"
              className="p-2 text-gray-600 hover:text-blue-600 hover:bg-gray-50 rounded-full transition-colors relative"
              title="Messages & Store Support"
            >
              <MessageSquare className="w-5 h-5" />
              {unreadChatCount > 0 && (
                <span className="absolute top-1 right-1 bg-indigo-600 text-white text-[10px] font-bold rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center">
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </span>
              )}
            </Link>

            {/* In-App Notifications */}
            <NotificationBell user={user} />

            {/* User Sign In / Profile */}
            {!isLoading && user ? (
              <Link href={'/profile'}>
                <div className="flex items-center gap-2 pl-2 pr-4 py-1.5 text-xs sm:text-sm font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 rounded-full border border-gray-200 transition-colors shadow-2xs">
                  <span className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 overflow-hidden">
                    {user.avatar?.url ? (
                      <img
                        src={user.avatar.url}
                        alt={user.name}
                        className="w-full h-full object-cover rounded-full"
                      />
                    ) : (
                      <User className="w-4 h-4" />
                    )}
                  </span>
                  <span className="max-w-[110px] lg:max-w-[130px] truncate">
                    {user.name}
                  </span>
                </div>
              </Link>
            ) : (
              <Link
                href="/login"
                className="flex items-center gap-2 pl-2 pr-4 py-1.5 text-xs sm:text-sm font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 rounded-full border border-gray-200 transition-colors shadow-2xs"
              >
                <span className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-500">
                  <User className="w-4 h-4" />
                </span>
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>

        {/* Desktop Bottom Navigation Bar with All Departments */}
        <HeaderBottom user={user && user} isLoading={isLoading} />
      </header>

      {/* Mobile Slide-Over Navigation Drawer */}
      <MobileNavDrawer
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        cartCount={cart.length}
        wishlistCount={wishList.length}
        unreadChatCount={unreadChatCount}
      />
    </>
  );
};

export default Header;
