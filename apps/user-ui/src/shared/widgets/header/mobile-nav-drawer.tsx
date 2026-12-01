'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import axiosInstance from '@/utils/axiosInstance';
import { getSellerUrl } from '@/utils/network';
import {
  X,
  Home,
  ShoppingBag,
  Store,
  Flame,
  Heart,
  ShoppingCart,
  ChevronRight,
  ChevronDown,
  Layers,
  Sparkles,
  MessageSquare,
} from 'lucide-react';

interface MobileNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cartCount: number;
  wishlistCount: number;
  unreadChatCount?: number;
}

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

const MobileNavDrawer: React.FC<MobileNavDrawerProps> = ({
  isOpen,
  onClose,
  cartCount,
  wishlistCount,
  unreadChatCount = 0,
}) => {
  const pathname = usePathname();
  const [categoriesOpen, setCategoriesOpen] = useState(false);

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

  if (!isOpen) return null;

  const navLinks = [
    { title: 'Home', href: '/', icon: Home },
    { title: 'All Products', href: '/products', icon: ShoppingBag },
    { title: 'Featured Shops', href: '/shops', icon: Store },
    { title: 'Special Offers', href: '/offers', icon: Flame, badge: 'Hot' },
    {
      title: 'Wishlist',
      href: '/wishlist',
      icon: Heart,
      badge: wishlistCount > 0 ? String(wishlistCount) : undefined,
    },
    {
      title: 'Cart',
      href: '/cart',
      icon: ShoppingCart,
      badge: cartCount > 0 ? String(cartCount) : undefined,
    },
    {
      title: 'Messages & Support',
      href: '/inbox',
      icon: MessageSquare,
      badge: unreadChatCount > 0 ? String(unreadChatCount) : undefined,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 md:hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity duration-300 animate-in fade-in"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <div className="fixed inset-y-0 left-0 w-[80%] max-w-xs bg-white shadow-2xl flex flex-col z-50 transform transition-transform duration-300 ease-out animate-in slide-in-from-left">
        {/* Simple Clean Header with Brand & Close Button */}
        <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-white">
          <Link href="/" onClick={onClose} className="flex items-center gap-1.5">
            <span className="font-poppins font-black text-xl tracking-tight text-gray-900">
              Hash<span className="text-blue-600">Cart</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-900 transition-colors cursor-pointer"
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Navigation Body */}
        <div className="flex-1 overflow-y-auto py-3 px-3 space-y-1">
          {navLinks.map((item, index) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={index}
                href={item.href}
                onClick={onClose}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-600'
                    : 'text-gray-700 hover:bg-gray-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    size={18}
                    className={isActive ? 'text-blue-600' : 'text-gray-500'}
                  />
                  <span>{item.title}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      item.badge === 'Hot'
                        ? 'bg-rose-100 text-rose-600'
                        : 'bg-blue-100 text-blue-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}

          {/* Categories Accordion */}
          <div className="pt-2 border-t border-gray-100 mt-2">
            <button
              type="button"
              onClick={() => setCategoriesOpen(!categoriesOpen)}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Layers size={18} className="text-gray-500" />
                <span>Shop by Category</span>
              </div>
              <ChevronDown
                size={16}
                className={`text-gray-400 transition-transform duration-200 ${
                  categoriesOpen ? 'rotate-180 text-blue-600' : ''
                }`}
              />
            </button>

            {categoriesOpen && (
              <div className="pl-9 pr-3 py-1 space-y-1 animate-in fade-in">
                {categories.map((cat) => (
                  <Link
                    key={cat}
                    href={`/products?category=${encodeURIComponent(cat)}`}
                    onClick={onClose}
                    className="block py-1.5 text-xs text-gray-600 hover:text-blue-600 transition-colors"
                  >
                    {cat}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="p-3 border-t border-gray-100 bg-gray-50/60">
          <a
            href={process.env.NEXT_PUBLIC_SELLER_URL || 'http://localhost:3001'}
            onClick={(e) => {
              e.preventDefault();
              onClose();
              window.location.assign(getSellerUrl());
            }}
            className="flex items-center justify-between p-2.5 bg-blue-50 border border-blue-200/80 rounded-xl text-xs font-bold text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-blue-600" />
              <span>Become a Verified Seller</span>
            </div>
            <ChevronRight size={14} />
          </a>
        </div>
      </div>
    </div>
  );
};

export default MobileNavDrawer;
