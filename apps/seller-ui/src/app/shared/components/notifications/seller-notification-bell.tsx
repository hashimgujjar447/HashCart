'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Package,
  MessageSquare,
  Star,
  UserPlus,
  CheckCheck,
  Trash2,
  Sparkles,
  X,
} from 'lucide-react';
import axiosInstance from '@/app/utils/axiosInstance';
import { useSeller } from '@/app/hooks/useSeller';
import { getSocket } from '@/app/utils/socket';

export interface SellerNotificationItem {
  id: string;
  recipientType: 'user' | 'seller';
  recipientId: string;
  title: string;
  message: string;
  type: 'order' | 'review' | 'message' | 'follow' | 'system' | string;
  redirectLink?: string | null;
  isRead: boolean;
  createdAt: string;
}

interface NotificationsResponse {
  notifications: SellerNotificationItem[];
  unreadCount: number;
}

const formatRelativeTime = (dateStr: string): string => {
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000),
  );
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
};

const getSellerTypeIcon = (type: string) => {
  switch (type) {
    case 'order':
      return (
        <div className="w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
          <Package size={15} />
        </div>
      );
    case 'review':
      return (
        <div className="w-8 h-8 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
          <Star size={15} />
        </div>
      );
    case 'message':
      return (
        <div className="w-8 h-8 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
          <MessageSquare size={15} />
        </div>
      );
    case 'follow':
      return (
        <div className="w-8 h-8 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center shrink-0">
          <UserPlus size={15} />
        </div>
      );
    default:
      return (
        <div className="w-8 h-8 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center shrink-0">
          <Sparkles size={15} />
        </div>
      );
  }
};

const SellerNotificationBell: React.FC = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const containerRef = useRef<HTMLDivElement>(null);
  const { seller } = useSeller();
  const shopId = seller?.shop?.id;

  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState<'all' | 'unread'>('all');

  const queryKey = ['seller-notifications', shopId];

  const { data } = useQuery<NotificationsResponse>({
    queryKey,
    queryFn: async () => {
      const res = await axiosInstance.get('/notifications/seller?limit=25');
      return {
        notifications: res.data?.notifications || [],
        unreadCount: res.data?.unreadCount || 0,
      };
    },
    enabled: Boolean(shopId),
    staleTime: 30000,
    refetchInterval: 60000,
  });

  const notifications = data?.notifications || [];
  const unreadCount = data?.unreadCount || 0;

  // Real-time Socket.io push updates for this shop
  useEffect(() => {
    if (!shopId) return;
    const socket = getSocket();
    socket.emit('join_shop', shopId);

    const handleNewNotification = (incoming: SellerNotificationItem) => {
      if (
        incoming.recipientType !== 'seller' ||
        incoming.recipientId !== shopId
      ) {
        return;
      }
      queryClient.setQueryData<NotificationsResponse>(queryKey, (old) => {
        const prevList = old?.notifications || [];
        if (prevList.some((n) => n.id === incoming.id)) return old;
        return {
          notifications: [incoming, ...prevList].slice(0, 30),
          unreadCount: (old?.unreadCount || 0) + (incoming.isRead ? 0 : 1),
        };
      });
    };

    socket.on('new_notification', handleNewNotification);
    return () => {
      socket.off('new_notification', handleNewNotification);
    };
  }, [shopId, queryClient]);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  if (!shopId) return null;

  const handleMarkAsRead = async (notif: SellerNotificationItem) => {
    if (!notif.isRead) {
      queryClient.setQueryData<NotificationsResponse>(queryKey, (old) => {
        if (!old) return old;
        return {
          notifications: old.notifications.map((n) =>
            n.id === notif.id ? { ...n, isRead: true } : n,
          ),
          unreadCount: Math.max(0, old.unreadCount - 1),
        };
      });
      try {
        await axiosInstance.put(`/notifications/seller/mark-read/${notif.id}`);
      } catch {
        queryClient.invalidateQueries({ queryKey });
      }
    }

    setIsOpen(false);
    if (notif.redirectLink) {
      router.push(notif.redirectLink);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    queryClient.setQueryData<NotificationsResponse>(queryKey, (old) => {
      if (!old) return old;
      return {
        notifications: old.notifications.map((n) => ({ ...n, isRead: true })),
        unreadCount: 0,
      };
    });
    try {
      await axiosInstance.put('/notifications/seller/mark-all-read');
    } catch {
      queryClient.invalidateQueries({ queryKey });
    }
  };

  const handleDelete = async (
    e: React.MouseEvent,
    notif: SellerNotificationItem,
  ) => {
    e.stopPropagation();
    queryClient.setQueryData<NotificationsResponse>(queryKey, (old) => {
      if (!old) return old;
      return {
        notifications: old.notifications.filter((n) => n.id !== notif.id),
        unreadCount: notif.isRead
          ? old.unreadCount
          : Math.max(0, old.unreadCount - 1),
      };
    });
    try {
      await axiosInstance.delete(`/notifications/seller/${notif.id}`);
    } catch {
      queryClient.invalidateQueries({ queryKey });
    }
  };

  const visibleList =
    tab === 'unread'
      ? notifications.filter((n) => !n.isRead)
      : notifications;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white relative transition cursor-pointer"
        title="Store Notifications"
        aria-label="Store Notifications"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-bold rounded-full min-w-[17px] h-[17px] px-1 flex items-center justify-center shadow">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed inset-x-3 top-[60px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2.5 sm:w-[390px] bg-[#0c121e] rounded-2xl shadow-2xl border border-slate-800 z-50 overflow-hidden animate-in fade-in zoom-in-95">
          {/* Header */}
          <div className="px-4 py-3 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white">Store Alerts</h3>
              {unreadCount > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  <CheckCheck size={13} />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 text-slate-400 hover:text-white sm:hidden cursor-pointer"
                aria-label="Close notifications"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="px-4 pt-2.5 pb-2 border-b border-slate-800/80 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                tab === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('unread')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                tab === 'unread'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {/* Notification Items */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-800/60">
            {visibleList.length > 0 ? (
              visibleList.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleMarkAsRead(notif)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleMarkAsRead(notif);
                  }}
                  className={`p-3.5 flex items-start gap-3 transition-colors cursor-pointer group ${
                    notif.isRead
                      ? 'hover:bg-slate-900/50'
                      : 'bg-blue-500/5 hover:bg-blue-500/10'
                  }`}
                >
                  {getSellerTypeIcon(notif.type)}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4
                        className={`text-xs leading-snug break-words ${
                          notif.isRead
                            ? 'font-medium text-slate-300'
                            : 'font-bold text-white'
                        }`}
                      >
                        {notif.title}
                      </h4>
                      {!notif.isRead && (
                        <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0 mt-1" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">
                      {notif.message}
                    </p>
                    <span className="text-[10px] text-slate-500 mt-1 block">
                      {formatRelativeTime(notif.createdAt)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => handleDelete(e, notif)}
                    className="p-1 text-slate-600 hover:text-rose-400 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition cursor-pointer shrink-0"
                    title="Remove alert"
                    aria-label="Remove alert"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))
            ) : (
              <div className="py-10 px-4 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-slate-800/80 text-slate-400 flex items-center justify-center mx-auto">
                  <Bell size={18} />
                </div>
                <p className="text-xs font-semibold text-slate-300">
                  {tab === 'unread' ? 'No unread alerts' : 'No store alerts yet'}
                </p>
                <p className="text-[11px] text-slate-500">
                  New orders, verified reviews, followers, and buyer messages
                  will appear here live.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SellerNotificationBell;
