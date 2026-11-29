'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  MessageSquare,
  Search,
  Store,
  ShieldCheck,
  Star,
  ArrowRight,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import axiosInstance from '@/utils/axiosInstance';
import { useUser } from '@/hooks/useUser';
import { getSocket } from '@/utils/socket';

interface Conversation {
  id: string;
  userId: string;
  shopId: string;
  lastMessage: string | null;
  lastMessageAt: string;
  unreadByUser: number;
  shop?: {
    id: string;
    name: string;
    avatar?: { url?: string } | string | null;
    address?: string;
    ratings?: number;
  };
}

const getShopAvatarUrl = (
  avatar?: { url?: string } | string | null,
): string | null => {
  if (!avatar) return null;
  if (typeof avatar === 'string') return avatar;
  if (typeof avatar === 'object' && avatar.url) return avatar.url;
  return null;
};

const formatMessageTime = (dateStr?: string): string => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  if (isToday) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const InboxTab = () => {
  const { user } = useUser();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const fetchConversations = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get('/chat/user-conversations');
      setConversations(res.data?.conversations || []);
    } catch {
      setConversations([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.id) {
      fetchConversations();
    }
  }, [user?.id]);

  // Real-time Socket.io sync so new messages & unread counts stay live
  useEffect(() => {
    if (!user?.id) return;
    const socket = getSocket();
    socket.emit('join_user', user.id);

    const handleConversationUpdated = (updatedConv: Conversation) => {
      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== updatedConv.id);
        return [updatedConv, ...filtered];
      });
    };

    socket.on('conversation_updated', handleConversationUpdated);
    return () => {
      socket.off('conversation_updated', handleConversationUpdated);
    };
  }, [user?.id]);

  const filteredConversations = conversations.filter((conv) =>
    (conv.shop?.name || 'Verified Store')
      .toLowerCase()
      .includes(searchQuery.toLowerCase()),
  );

  const totalUnread = conversations.reduce(
    (sum, c) => sum + (c.unreadByUser || 0),
    0,
  );

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-gray-100 mb-5">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-gray-900 tracking-tight">
              Inbox
            </h2>
            {totalUnread > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-700">
                {totalUnread} unread
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Select any store conversation to continue chatting in real time.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={fetchConversations}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          <Link
            href="/inbox"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors shadow-2xs"
          >
            <span>Open Full Chat</span>
            <ExternalLink size={13} />
          </Link>
        </div>
      </div>

      {/* Search bar (shown when conversations exist) */}
      {conversations.length > 0 && (
        <div className="relative mb-4">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations by store name..."
            className="w-full pl-9 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-800 placeholder-gray-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition"
          />
          <Search
            size={14}
            className="absolute left-3 top-3 text-gray-400 pointer-events-none"
          />
        </div>
      )}

      {/* Conversations List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="p-4 border border-gray-100 rounded-xl bg-white flex items-center gap-3 animate-pulse"
            >
              <div className="w-11 h-11 rounded-full bg-gray-200 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="w-32 h-3.5 bg-gray-200 rounded" />
                <div className="w-48 h-3 bg-gray-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredConversations.length > 0 ? (
        <div className="divide-y divide-gray-100 border border-gray-200/80 rounded-2xl overflow-hidden bg-white">
          {filteredConversations.map((conv) => {
            const shopName = conv.shop?.name || 'Verified Store';
            const avatarUrl = getShopAvatarUrl(conv.shop?.avatar);
            const hasUnread = conv.unreadByUser > 0;

            return (
              <Link
                key={conv.id}
                href={`/inbox?shopId=${conv.shopId}`}
                className={`p-3.5 sm:p-4 flex items-center gap-3.5 transition-colors hover:bg-blue-50/40 group ${
                  hasUnread ? 'bg-blue-50/20' : 'bg-white'
                }`}
              >
                {/* Shop Avatar */}
                <div className="relative shrink-0">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={shopName}
                      className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover bg-purple-100 border border-purple-200"
                    />
                  ) : (
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-blue-100 text-blue-700 border border-blue-200 flex items-center justify-center font-bold text-sm">
                      {shopName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full" />
                </div>

                {/* Conversation Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h4 className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-blue-600 transition-colors truncate">
                        {shopName}
                      </h4>
                      <ShieldCheck
                        size={13}
                        className="text-emerald-600 shrink-0"
                      />
                      {conv.shop?.ratings ? (
                        <span className="hidden sm:inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-500 shrink-0">
                          <Star size={11} className="fill-amber-500" />
                          <span>{Number(conv.shop.ratings).toFixed(1)}</span>
                        </span>
                      ) : null}
                    </div>

                    <span className="text-[11px] text-gray-400 shrink-0">
                      {formatMessageTime(conv.lastMessageAt)}
                    </span>
                  </div>

                  <p
                    className={`text-xs truncate mt-0.5 ${
                      hasUnread
                        ? 'font-semibold text-gray-900'
                        : 'text-gray-500'
                    }`}
                  >
                    {conv.lastMessage || 'Open conversation'}
                  </p>
                </div>

                {/* Unread Badge & Arrow */}
                <div className="flex items-center gap-2 shrink-0">
                  {hasUnread && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white">
                      {conv.unreadByUser}
                    </span>
                  )}
                  <ArrowRight
                    size={15}
                    className="text-gray-300 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all"
                  />
                </div>
              </Link>
            );
          })}
        </div>
      ) : conversations.length > 0 ? (
        <div className="text-center py-12 px-4 border border-dashed border-gray-200 rounded-xl bg-white">
          <p className="text-xs font-semibold text-gray-700">
            No store conversations match &quot;{searchQuery}&quot;
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-2 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
          >
            Clear Search
          </button>
        </div>
      ) : (
        <div className="text-center py-14 px-4 border border-dashed border-gray-200 rounded-2xl bg-white">
          <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
            <MessageSquare size={22} />
          </div>
          <h3 className="text-sm font-bold text-gray-900 mb-1">
            No Conversations Yet
          </h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mb-5">
            When you message a seller from their shop or product page, your
            conversations will appear here.
          </p>
          <Link
            href="/shops"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors shadow-2xs"
          >
            <Store size={14} />
            <span>Explore Verified Shops</span>
          </Link>
        </div>
      )}
    </div>
  );
};

export default InboxTab;
