'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import HeaderBottom from './header/header-bottom';
import { useUser } from '@/hooks/useUser';
import { useStore } from '@/store';
import axiosInstance from '@/utils/axiosInstance';
import { Search, X, ChevronRight, Loader2 } from 'lucide-react';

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
    <header className="w-full bg-white border-b border-gray-100 shadow-xs z-50">
      <div className="w-[88%] max-w-7xl mx-auto py-3.5 flex items-center justify-between gap-6">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 shrink-0">
          <span className="font-poppins font-extrabold text-2xl tracking-tight text-gray-900">
            Hash<span className="text-blue-600">Cart</span>
          </span>
        </Link>

        {/* Live Search Bar with Dropdown */}
        <div ref={searchContainerRef} className="flex-1 max-w-2xl relative">
          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center w-full rounded-full border border-gray-200 bg-gray-50/60 hover:bg-white focus-within:bg-white focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100 transition-all duration-200"
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => {
                if (searchQuery.trim().length >= 2) setIsOpen(true);
              }}
              placeholder="Search products, brands and categories..."
              className="w-full px-5 py-2.5 bg-transparent font-poppins text-sm text-gray-800 placeholder-gray-400 outline-none"
            />

            {/* Clear Button */}
            {searchQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="p-1 text-gray-400 hover:text-gray-600 transition-colors mr-1 cursor-pointer"
                title="Clear search"
              >
                <X size={16} />
              </button>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              className="mr-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-full flex items-center justify-center transition-colors duration-200 cursor-pointer shadow-xs shrink-0"
              aria-label="Search"
            >
              <Search className="w-4 h-4" />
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

                  <div className="divide-y divide-gray-50 max-h-[380px] overflow-y-auto scrollbar-thin">
                    {liveResults.map((item) => (
                      <Link
                        key={item.id}
                        href={`/product/${item.slug || item.id}`}
                        onClick={() => setIsOpen(false)}
                        className="flex items-center gap-3.5 p-3 hover:bg-blue-50/50 transition-colors group"
                      >
                        <div className="w-12 h-12 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1 shrink-0 overflow-hidden">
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
                <div className="py-8 px-4 text-center">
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

        {/* Right Navigation Actions */}
        <div className="flex items-center gap-3 shrink-0 font-poppins">
          {/* Wishlist */}
          <Link
            href="/wishlist"
            className="p-2 text-gray-600 hover:text-blue-600 hover:bg-gray-50 rounded-full transition-colors relative"
            title="Wishlist"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
              />
            </svg>
            <span className="absolute 1 top-1 right-1 bg-red-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
              {wishList.length}
            </span>
          </Link>

          {/* Cart */}
          <Link
            href="/cart"
            className="p-2 text-gray-600 hover:text-blue-600 hover:bg-gray-50 rounded-full transition-colors relative"
            title="Cart"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
              />
            </svg>
            <span className="absolute 1 top-1 right-1 bg-blue-600 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
              {cart.length}
            </span>
          </Link>

          {/* User Sign In / Profile */}
          {!isLoading && user ? (
            <Link href={'/profile'}>
              <div className="flex items-center gap-2 pl-2 pr-4 py-1.5 text-sm font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 rounded-full border border-gray-200 transition-colors">
                <span className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 overflow-hidden">
                  {user.avatar?.url ? (
                    <img
                      src={user.avatar.url}
                      alt={user.name}
                      className="w-full h-full object-cover rounded-full"
                    />
                  ) : (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                      />
                    </svg>
                  )}
                </span>
                <span className="max-w-[120px] truncate">{user.name}</span>
              </div>
            </Link>
          ) : (
            <Link
              href="/login"
              className="flex items-center gap-2 pl-2 pr-4 py-1.5 text-sm font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 rounded-full border border-gray-200 transition-colors"
            >
              <span className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-500">
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                  />
                </svg>
              </span>
              <span>Sign In</span>
            </Link>
          )}
        </div>
      </div>
      <HeaderBottom user={user && user} isLoading={isLoading} />
    </header>
  );
};

export default Header;
