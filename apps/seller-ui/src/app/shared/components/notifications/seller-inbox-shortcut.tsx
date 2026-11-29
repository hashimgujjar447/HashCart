'use client';

import Link from 'next/link';
import { Mail } from 'lucide-react';
import { useSeller } from '@/app/hooks/useSeller';
import { useSellerUnreadChatCount } from '@/app/hooks/useSellerUnreadChatCount';

/**
 * Top utility bar shortcut to the seller inbox showing a live unread count badge.
 */
const SellerInboxShortcut = () => {
  const { seller } = useSeller();
  const unreadCount = useSellerUnreadChatCount(seller?.shop?.id);

  return (
    <Link
      href="/dashboard/inbox"
      className="relative p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition"
      title={
        unreadCount > 0
          ? `Customer Inquiries (${unreadCount} unread)`
          : 'Customer Inquiries'
      }
    >
      <Mail size={18} />
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </Link>
  );
};

export default SellerInboxShortcut;
