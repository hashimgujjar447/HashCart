'use client';
import React, { useEffect, useState, useRef } from 'react';
import { navItems } from '@/config/constants';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useStore } from '@/store';
import { useUnreadChatCount } from '@/hooks/useUnreadChatCount';
import NotificationBell from '@/shared/components/notifications/notification-bell';
import axiosInstance from '@/utils/axiosInstance';
import { getSellerUrl } from '@/utils/network';
import { useQuery } from '@tanstack/react-query';
import {
  Menu,
  ChevronDown,
  Heart,
  ShoppingCart,
  User,
  ChevronRight,
  MessageSquare,
} from 'lucide-react';

type props = {
  user: any;
  isLoading: boolean;
};

const DEFAULT_CATEGORIES = [
  'Electronics',
  'Fashion',
  'Home & Kitchen',
  'Beauty & Personal Care',
  'Sports & Outdoors',
  'Books',
  'Toys & Games',
  'Health & Wellness',
  'Grocery & Gourmet',
];

const HeaderBottom = ({ user, isLoading }: props) => {
  const [isSticky, setIsSticky] = useState(false);
  const [isDeptOpen, setIsDeptOpen] = useState(false);
  const { cart, wishList } = useStore();
  const unreadChatCount = useUnreadChatCount(user?.id);
  const pathname = usePathname();
  const deptRef = useRef<HTMLDivElement>(null);

  const { data: fetchedCategories } = useQuery<string[]>({
    queryKey: ['site-categories'],
    queryFn: async () => {
      try {
        const res = await axiosInstance.get('/product/get-categories');
        return Array.isArray(res.data?.categories) ? res.data.categories : [];
      } catch {
        return [];
      }
    },
    staleTime: 5 * 60 * 1000,
  });

  const categories =
    fetchedCategories && fetchedCategories.length > 0
      ? fetchedCategories
      : DEFAULT_CATEGORIES;

  useEffect(() => {
    const handleScroll = () => {
      setIsSticky(window.scrollY > 100);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (deptRef.current && !deptRef.current.contains(e.target as Node)) {
        setIsDeptOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div
      className={`hidden md:block w-full transition-all duration-300 font-poppins ${
        isSticky
          ? 'fixed top-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md shadow-sm border-b border-gray-100 py-2'
          : 'bg-white border-t border-gray-100'
      }`}
    >
      <div className="w-[92%] sm:w-[88%] max-w-7xl mx-auto flex items-center justify-between">
        {/* Left: All Departments Button & Dropdown */}
        <div ref={deptRef} className="relative">
          <button
            type="button"
            onClick={() => setIsDeptOpen(!isDeptOpen)}
            className="flex items-center gap-3 px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs sm:text-sm rounded-t-md transition-colors cursor-pointer shadow-xs"
          >
            <Menu className="w-4 h-4" />
            <span>All Departments</span>
            <ChevronDown
              className={`w-4 h-4 ml-3 transition-transform duration-200 ${
                isDeptOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {/* Departments Dropdown */}
          {isDeptOpen && (
            <div className="absolute top-full left-0 w-64 bg-white rounded-b-2xl shadow-xl border border-gray-100 py-2 z-50 animate-in fade-in zoom-in-95">
              <div className="px-4 py-2 border-b border-gray-50 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                Browse Categories
              </div>
              {categories.map((cat) => (
                <Link
                  key={cat}
                  href={`/products?category=${encodeURIComponent(cat)}`}
                  onClick={() => setIsDeptOpen(false)}
                  className="flex items-center justify-between px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition-colors group"
                >
                  <span>{cat}</span>
                  <ChevronRight
                    size={14}
                    className="text-gray-300 group-hover:text-blue-600 transition-colors"
                  />
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Center: Navigation Links */}
        <nav className="flex items-center gap-6 lg:gap-8">
          {navItems?.map((item, index) => {
            const isExternal = Boolean(item.external) || item.href.startsWith('http');
            const isActive =
              !isExternal &&
              (item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href));

            if (isExternal) {
              return (
                <a
                  key={index}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    window.location.assign(getSellerUrl());
                  }}
                  className="text-xs sm:text-sm font-semibold transition-colors py-2 relative text-gray-700 hover:text-blue-600 cursor-pointer"
                >
                  {item.title}
                </a>
              );
            }

            return (
              <Link
                key={index}
                href={item.href}
                className={`text-xs sm:text-sm font-semibold transition-colors py-2 relative ${
                  isActive
                    ? 'text-blue-600'
                    : 'text-gray-700 hover:text-blue-600'
                }`}
              >
                {item.title}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right: Sticky User / Wishlist / Cart */}
        {isSticky && (
          <div className="flex items-center gap-4 lg:gap-5">
            <Link
              href={`${user?.id ? '/profile' : '/login'}`}
              className="flex items-center gap-2"
            >
              <div className="w-7 h-7 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 overflow-hidden">
                {user?.avatar?.url ? (
                  <img
                    src={user.avatar.url}
                    alt={user.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="flex flex-col text-left leading-tight">
                <span className="text-[10px] text-gray-400">Hello,</span>
                <span className="text-xs font-bold text-gray-800 max-w-[90px] truncate">
                  {!isLoading && user ? user.name : 'Sign In'}
                </span>
              </div>
            </Link>

            <Link
              href="/wishlist"
              className="relative p-1 text-gray-700 hover:text-blue-600 transition-colors"
              title="Wishlist"
            >
              <Heart className="w-5 h-5" />
              {wishList.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                  {wishList.length}
                </span>
              )}
            </Link>

            <Link
              href="/cart"
              className="relative p-1 text-gray-700 hover:text-blue-600 transition-colors"
              title="Cart"
            >
              <ShoppingCart className="w-5 h-5" />
              {cart.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-blue-600 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                  {cart.length}
                </span>
              )}
            </Link>

            <Link
              href="/inbox"
              className="relative p-1 text-gray-700 hover:text-blue-600 transition-colors"
              title="Messages"
            >
              <MessageSquare className="w-5 h-5" />
              {unreadChatCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-indigo-600 text-white text-[9px] font-bold rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center">
                  {unreadChatCount > 99 ? '99+' : unreadChatCount}
                </span>
              )}
            </Link>

            <NotificationBell user={user} compact />
          </div>
        )}
      </div>
    </div>
  );
};

export default HeaderBottom;
