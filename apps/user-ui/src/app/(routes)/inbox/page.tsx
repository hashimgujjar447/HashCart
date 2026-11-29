'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  MessageSquare,
  Send,
  Search,
  Store,
  Check,
  CheckCheck,
  ArrowLeft,
  ShoppingBag,
  ExternalLink,
  ShieldCheck,
  Star,
  Sparkles,
  X,
  AlertCircle,
} from 'lucide-react';
import { useUser } from '@/hooks/useUser';
import axiosInstance from '@/utils/axiosInstance';
import { getSocket } from '@/utils/socket';

interface Message {
  id: string;
  conversationId: string;
  senderType: 'user' | 'seller';
  senderId: string;
  text: string;
  seen: boolean;
  createdAt: string;
}

interface Conversation {
  id: string;
  userId: string;
  shopId: string;
  lastMessage: string | null;
  lastMessageAt: string;
  unreadByUser: number;
  unreadBySeller: number;
  isDraft?: boolean;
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

function InboxContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetShopId = searchParams.get('shopId');

  const queryClient = useQueryClient();
  const { user, isLoading: userLoading } = useUser();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] =
    useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [sellerTyping, setSellerTyping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const justPromotedIdRef = useRef<string | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // 1. Fetch conversations list
  const fetchConversations = async (autoSelectShopId?: string | null) => {
    if (!user) return;
    setLoadingConvs(true);
    setErrorMsg(null);
    try {
      const res = await axiosInstance.get('/chat/user-conversations');
      const convList: Conversation[] = res.data?.conversations || [];

      if (autoSelectShopId) {
        // Find existing real conversation or build an instant draft for this shop
        await handleSelectShop(autoSelectShopId, convList);
      } else {
        setConversations(convList);
        if (convList.length > 0 && !selectedConversation) {
          setSelectedConversation(convList[0]);
        }
      }
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          'Unable to load conversations right now. Please try again.',
      );
      // Even if existing list fails, still try opening targeted shop draft
      if (autoSelectShopId) {
        await handleSelectShop(autoSelectShopId, []);
      }
    } finally {
      setLoadingConvs(false);
    }
  };

  // 2. Select existing conversation or open temporary Draft Conversation by shopId
  const handleSelectShop = async (
    shopId: string,
    existingList: Conversation[] = conversations,
  ) => {
    const existing = existingList.find((c) => c.shopId === shopId);
    if (existing) {
      setConversations(existingList);
      setSelectedConversation(existing);
      return;
    }

    // Fetch lightweight shop preview so user can immediately see shop & message them
    let shopInfo: Conversation['shop'] = {
      id: shopId,
      name: 'Store Support',
      avatar: null,
    };

    try {
      const previewRes = await axiosInstance.get(`/chat/shop-preview/${shopId}`);
      if (previewRes.data?.shop) {
        shopInfo = previewRes.data.shop;
      }
    } catch {
      try {
        const fallbackRes = await axiosInstance.get(`/auth/get-shop/${shopId}`);
        if (fallbackRes.data?.shop) {
          shopInfo = fallbackRes.data.shop;
        }
      } catch {
        setErrorMsg('Could not load store details for this chat.');
      }
    }

    const draftConv: Conversation = {
      id: `draft_${shopId}`,
      userId: user?.id || '',
      shopId,
      lastMessage: null,
      lastMessageAt: new Date().toISOString(),
      unreadByUser: 0,
      unreadBySeller: 0,
      isDraft: true,
      shop: shopInfo,
    };

    // Keep only real conversations + this new draft at the top
    const cleanedList = existingList.filter((c) => !c.isDraft);
    setConversations([draftConv, ...cleanedList]);
    setSelectedConversation(draftConv);
  };

  useEffect(() => {
    if (user?.id) {
      fetchConversations(targetShopId);
    }
  }, [user?.id, targetShopId]);

  // Select a conversation from sidebar (auto-removes any unsent draft if switching away)
  const handleSelectConversation = (conv: Conversation) => {
    if (selectedConversation?.id === conv.id) return;

    // Remove unsent drafts when user switches to a different real conversation
    if (!conv.isDraft) {
      setConversations((prev) => prev.filter((c) => !c.isDraft));
      if (targetShopId) {
        router.replace('/inbox', { scroll: false });
      }
    }
    setSellerTyping(false);
    setSelectedConversation(conv);
  };

  // Manually dismiss an unsent draft conversation
  const handleDismissDraft = (draftId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const remaining = conversations.filter((c) => c.id !== draftId);
    setConversations(remaining);
    if (selectedConversation?.id === draftId) {
      setSelectedConversation(remaining.length > 0 ? remaining[0] : null);
    }
    if (targetShopId) {
      router.replace('/inbox', { scroll: false });
    }
  };

  // Handle mobile back button
  const handleMobileBack = () => {
    if (selectedConversation?.isDraft) {
      setConversations((prev) =>
        prev.filter((c) => c.id !== selectedConversation.id),
      );
      if (targetShopId) {
        router.replace('/inbox', { scroll: false });
      }
    }
    setSelectedConversation(null);
  };

  // 3. Fetch messages when selectedConversation changes (skip for unsent drafts)
  useEffect(() => {
    if (!selectedConversation?.id || !user?.id) return;

    if (
      selectedConversation.isDraft ||
      selectedConversation.id.startsWith('draft_')
    ) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    if (justPromotedIdRef.current === selectedConversation.id) {
      justPromotedIdRef.current = null;
      return;
    }

    const fetchMessages = async () => {
      setLoadingMessages(true);
      try {
        const res = await axiosInstance.get(
          `/chat/messages/${selectedConversation.id}`,
        );
        setMessages(res.data?.messages || []);

        // Mark as seen in backend
        await axiosInstance.put(
          `/chat/mark-seen/${selectedConversation.id}`,
        );
        queryClient.invalidateQueries({
          queryKey: ['user-unread-chat', user.id],
        });

        // Update local unread counter
        setConversations((prev) =>
          prev.map((c) =>
            c.id === selectedConversation.id ? { ...c, unreadByUser: 0 } : c,
          ),
        );
      } catch {
        setErrorMsg('Failed to load message history.');
      } finally {
        setLoadingMessages(false);
        setTimeout(scrollToBottom, 100);
      }
    };

    fetchMessages();
  }, [selectedConversation?.id, selectedConversation?.isDraft, user?.id]);

  // 4. Socket.io Event Listeners
  useEffect(() => {
    if (!user?.id) return;

    const socket = getSocket();
    const isRealConversation =
      selectedConversation?.id &&
      !selectedConversation.isDraft &&
      !selectedConversation.id.startsWith('draft_');

    // Join user channel
    socket.emit('join_user', user.id);

    // If real conversation is open, join its room
    if (isRealConversation && selectedConversation) {
      socket.emit('join_conversation', selectedConversation.id);
      socket.emit('mark_seen', {
        conversationId: selectedConversation.id,
        readerType: 'user',
        readerId: user.id,
      });
    }

    // Handle new incoming message
    const handleNewMessage = (newMessage: Message) => {
      if (
        isRealConversation &&
        newMessage.conversationId === selectedConversation?.id
      ) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMessage.id)) return prev;
          return [...prev, newMessage];
        });
        setTimeout(scrollToBottom, 50);

        if (newMessage.senderType === 'seller') {
          socket.emit('mark_seen', {
            conversationId: selectedConversation.id,
            readerType: 'user',
            readerId: user.id,
          });
        }
      }

      // Update conversations list with latest message snippet
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === newMessage.conversationId) {
            return {
              ...c,
              lastMessage: newMessage.text,
              lastMessageAt: newMessage.createdAt,
              unreadByUser:
                newMessage.conversationId === selectedConversation?.id
                  ? 0
                  : c.unreadByUser +
                    (newMessage.senderType === 'seller' ? 1 : 0),
            };
          }
          return c;
        }),
      );
    };

    // Handle conversation metadata updates from backend
    const handleConversationUpdated = (updatedConv: Conversation) => {
      setConversations((prev) => {
        const filtered = prev.filter(
          (c) =>
            c.id !== updatedConv.id &&
            !(c.isDraft && c.shopId === updatedConv.shopId),
        );
        return [updatedConv, ...filtered];
      });
    };

    // Typing indicators
    const handleUserTyping = (data: {
      conversationId: string;
      senderType: string;
    }) => {
      if (
        isRealConversation &&
        data.conversationId === selectedConversation?.id &&
        data.senderType === 'seller'
      ) {
        setSellerTyping(true);
      }
    };

    const handleUserStopTyping = (data: { conversationId: string }) => {
      if (data.conversationId === selectedConversation?.id) {
        setSellerTyping(false);
      }
    };

    const handleMessagesMarkedSeen = (data: {
      conversationId: string;
      readerType: string;
    }) => {
      if (
        isRealConversation &&
        data.conversationId === selectedConversation?.id &&
        data.readerType === 'seller'
      ) {
        setMessages((prev) => prev.map((m) => ({ ...m, seen: true })));
      }
    };

    socket.on('new_message', handleNewMessage);
    socket.on('conversation_updated', handleConversationUpdated);
    socket.on('user_typing', handleUserTyping);
    socket.on('user_stop_typing', handleUserStopTyping);
    socket.on('messages_marked_seen', handleMessagesMarkedSeen);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('conversation_updated', handleConversationUpdated);
      socket.off('user_typing', handleUserTyping);
      socket.off('user_stop_typing', handleUserStopTyping);
      socket.off('messages_marked_seen', handleMessagesMarkedSeen);
      if (isRealConversation && selectedConversation) {
        socket.emit('leave_conversation', selectedConversation.id);
      }
    };
  }, [user?.id, selectedConversation?.id, selectedConversation?.isDraft]);

  // 5. Send message action (creates DB conversation automatically if draft!)
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || !selectedConversation || !user || sending) return;

    setSending(true);
    setErrorMsg(null);
    setInputText('');

    const isDraft =
      Boolean(selectedConversation.isDraft) ||
      selectedConversation.id.startsWith('draft_');

    const socket = getSocket();
    if (!isDraft) {
      socket.emit('stop_typing', {
        conversationId: selectedConversation.id,
        senderId: user.id,
      });
    }

    try {
      const payload = isDraft
        ? { shopId: selectedConversation.shopId, text: trimmed }
        : { conversationId: selectedConversation.id, text: trimmed };

      const res = await axiosInstance.post('/chat/send-message', payload);

      const sentMsg: Message | undefined = res.data?.message;
      const realConv: Conversation | undefined = res.data?.conversation;

      if (realConv) {
        // Replace draft or update existing conversation in sidebar & active view
        setConversations((prev) => {
          const withoutDraftAndDup = prev.filter(
            (c) =>
              c.id !== realConv.id &&
              !(c.isDraft && c.shopId === realConv.shopId),
          );
          return [realConv, ...withoutDraftAndDup];
        });

        if (isDraft) {
          justPromotedIdRef.current = realConv.id;
          setSelectedConversation(realConv);
          socket.emit('join_conversation', realConv.id);
        }
      }

      if (sentMsg) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === sentMsg.id)) return prev;
          return [...prev, sentMsg];
        });
        setTimeout(scrollToBottom, 50);
      }
    } catch (err: any) {
      setInputText(trimmed);
      setErrorMsg(
        err?.response?.data?.message || 'Failed to send message. Please retry.',
      );
    } finally {
      setSending(false);
    }
  };

  // 6. Typing change handler with debounced stop_typing
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);
    if (
      !selectedConversation?.id ||
      selectedConversation.isDraft ||
      selectedConversation.id.startsWith('draft_') ||
      !user
    ) {
      return;
    }

    const socket = getSocket();
    socket.emit('typing', {
      conversationId: selectedConversation.id,
      senderId: user.id,
      senderName: user.name,
      senderType: 'user',
    });

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('stop_typing', {
        conversationId: selectedConversation.id,
        senderId: user.id,
      });
    }, 1500);
  };

  // Filter conversations by search term
  const filteredConversations = conversations.filter((c) =>
    (c.shop?.name || 'Store').toLowerCase().includes(searchQuery.toLowerCase()),
  );

  // Unauthenticated State
  if (!userLoading && !user) {
    const redirectTarget = targetShopId
      ? `/inbox?shopId=${encodeURIComponent(targetShopId)}`
      : '/inbox';
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4 font-poppins">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-gray-100 shadow-xl text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto shadow-xs">
            <MessageSquare size={32} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              Sign In to Chat with Stores
            </h2>
            <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
              Connect directly with verified merchants, ask questions about
              products, and receive delivery updates in real-time.
            </p>
          </div>
          <Link
            href={`/login?redirect=${encodeURIComponent(redirectTarget)}`}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <span>Log In to Access Messages</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-[calc(100vh-140px)] bg-[#f8f9fa] py-2 sm:py-6 font-poppins overflow-x-hidden">
      <div className="w-full px-2.5 sm:px-0 sm:w-[90%] max-w-7xl mx-auto space-y-2.5 sm:space-y-4">
        {/* Header Breadcrumbs (hidden on mobile when chat is active to maximize screen height) */}
        <div
          className={`${
            selectedConversation ? 'hidden md:flex' : 'flex'
          } items-center justify-between gap-2 px-1 sm:px-0`}
        >
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-black text-gray-900 tracking-tight flex items-center gap-2 flex-wrap">
              <span>Customer Messages</span>
              <span className="text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                Live Chat
              </span>
            </h1>
            <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5">
              Real-time direct communication with verified store owners
            </p>
          </div>

          <Link
            href="/products"
            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 transition shrink-0"
          >
            <ShoppingBag size={14} />
            <span>Continue Shopping</span>
          </Link>
        </div>

        {/* Inline error alert */}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle size={15} className="shrink-0" />
              <span className="break-words">{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-500 hover:text-rose-800 cursor-pointer shrink-0"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Main Messenger Box */}
        <div className="w-full bg-white rounded-2xl sm:rounded-3xl border border-gray-200/90 shadow-sm overflow-hidden flex h-[calc(100dvh-135px)] min-h-[440px] sm:h-[640px] md:h-[680px]">
          {/* Left Column: Conversations List */}
          <div
            className={`w-full md:w-[340px] lg:w-[380px] min-w-0 border-r border-gray-100 flex flex-col bg-white shrink-0 ${
              selectedConversation ? 'hidden md:flex' : 'flex'
            }`}
          >
            {/* Search conversations */}
            <div className="p-3.5 border-b border-gray-100">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search store conversations..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-800 placeholder-gray-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition"
                />
                <Search
                  size={14}
                  className="absolute left-3 top-2.5 text-gray-400"
                />
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto divide-y divide-gray-50">
              {loadingConvs ? (
                <div className="p-4 space-y-3">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="flex items-center gap-3 animate-pulse"
                    >
                      <div className="w-11 h-11 bg-gray-100 rounded-full shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <div className="w-24 h-3.5 bg-gray-100 rounded" />
                        <div className="w-36 h-2.5 bg-gray-50 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredConversations.length > 0 ? (
                filteredConversations.map((conv) => {
                  const isSelected = selectedConversation?.id === conv.id;
                  const avatarUrl = getShopAvatarUrl(conv.shop?.avatar);
                  const shopName = conv.shop?.name || 'Verified Store';

                  return (
                    <div
                      key={conv.id}
                      onClick={() => handleSelectConversation(conv)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          handleSelectConversation(conv);
                        }
                      }}
                      className={`w-full p-3.5 flex items-start gap-3 transition-colors text-left cursor-pointer group ${
                        isSelected
                          ? 'bg-blue-50/70 border-l-4 border-blue-600'
                          : 'hover:bg-gray-50'
                      }`}
                    >
                      <div className="relative shrink-0">
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt={shopName}
                            className="w-11 h-11 rounded-full object-cover bg-purple-100 border border-purple-200"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-blue-100 text-blue-700 border border-blue-200 flex items-center justify-center font-bold text-sm">
                            {shopName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <h4 className="font-bold text-xs sm:text-sm text-gray-900 truncate">
                              {shopName}
                            </h4>
                            {conv.isDraft && (
                              <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-700 shrink-0">
                                New
                              </span>
                            )}
                          </div>

                          {conv.isDraft ? (
                            <button
                              type="button"
                              onClick={(e) => handleDismissDraft(conv.id, e)}
                              className="p-0.5 text-gray-400 hover:text-rose-600 rounded transition-colors cursor-pointer shrink-0"
                              title="Dismiss unsent chat"
                              aria-label="Dismiss unsent chat"
                            >
                              <X size={13} />
                            </button>
                          ) : (
                            <span className="text-[10px] text-gray-400 shrink-0">
                              {conv.lastMessageAt
                                ? new Date(
                                    conv.lastMessageAt,
                                  ).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : ''}
                            </span>
                          )}
                        </div>

                        <p
                          className={`text-xs truncate mt-0.5 ${
                            conv.isDraft
                              ? 'text-blue-600 font-medium italic'
                              : 'text-gray-500'
                          }`}
                        >
                          {conv.isDraft
                            ? 'Write a message to start chatting...'
                            : conv.lastMessage || 'Conversation started'}
                        </p>
                      </div>

                      {!conv.isDraft && conv.unreadByUser > 0 && (
                        <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white shrink-0">
                          {conv.unreadByUser}
                        </span>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                    <Store size={18} />
                  </div>
                  <h4 className="text-xs font-bold text-gray-800">
                    No Store Chats Yet
                  </h4>
                  <p className="text-[11px] text-gray-500 max-w-xs mx-auto">
                    When you click &quot;Chat with Seller&quot; on any product,
                    your inquiries will appear here.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Chat Window */}
          <div
            className={`flex-1 min-w-0 w-full flex flex-col bg-gray-50/30 ${
              !selectedConversation ? 'hidden md:flex' : 'flex'
            }`}
          >
            {selectedConversation ? (
              <>
                {/* Chat Top Bar */}
                <div className="p-2.5 sm:p-4 bg-white border-b border-gray-100 flex items-center justify-between gap-2 sm:gap-3 shadow-2xs min-w-0">
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                    {/* Mobile Back Button */}
                    <button
                      type="button"
                      onClick={handleMobileBack}
                      className="p-1.5 -ml-1 text-gray-500 hover:text-gray-900 md:hidden cursor-pointer shrink-0 rounded-lg hover:bg-gray-100"
                      aria-label="Back to conversations"
                    >
                      <ArrowLeft size={18} />
                    </button>

                    <div className="relative shrink-0">
                      {getShopAvatarUrl(selectedConversation.shop?.avatar) ? (
                        <img
                          src={
                            getShopAvatarUrl(selectedConversation.shop?.avatar)!
                          }
                          alt={selectedConversation.shop?.name || 'Shop'}
                          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover bg-purple-100 border border-purple-200"
                        />
                      ) : (
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-blue-100 text-blue-700 border border-blue-200 flex items-center justify-center font-bold text-sm">
                          {(selectedConversation.shop?.name || 'S')
                            .charAt(0)
                            .toUpperCase()}
                        </div>
                      )}
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h3 className="font-extrabold text-xs sm:text-sm text-gray-900 truncate">
                          {selectedConversation.shop?.name ||
                            'Verified Merchant'}
                        </h3>
                        <span
                          className="inline-flex items-center gap-0.5 text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-semibold shrink-0"
                          title="Verified Merchant"
                        >
                          <ShieldCheck size={11} />
                          <span className="hidden sm:inline">Verified</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] text-gray-400">
                        {selectedConversation.shop?.ratings ? (
                          <>
                            <span className="flex items-center gap-0.5 text-amber-500 font-semibold shrink-0">
                              <Star size={11} className="fill-amber-500" />
                              <span>
                                {Number(
                                  selectedConversation.shop.ratings,
                                ).toFixed(1)}
                              </span>
                            </span>
                            <span>•</span>
                          </>
                        ) : null}
                        <span className="text-emerald-600 font-medium whitespace-nowrap truncate">
                          {selectedConversation.isDraft
                            ? 'Ready to Chat'
                            : 'Active Now'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Visit Store Button */}
                  <Link
                    href={`/shop/${selectedConversation.shopId}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700 text-[11px] sm:text-xs font-semibold rounded-xl transition cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <span className="sm:hidden">Store</span>
                    <span className="hidden sm:inline">Visit Store</span>
                    <ExternalLink size={12} />
                  </Link>
                </div>

                {/* Messages Feed Container */}
                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6 space-y-3 bg-[#fdfdfd]">
                  {loadingMessages ? (
                    <div className="flex items-center justify-center h-full text-xs text-gray-400">
                      Loading message history...
                    </div>
                  ) : messages.length > 0 ? (
                    messages.map((msg) => {
                      const isMe = msg.senderType === 'user';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${
                            isMe ? 'items-end' : 'items-start'
                          }`}
                        >
                          <div
                            className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm leading-relaxed shadow-2xs ${
                              isMe
                                ? 'bg-blue-600 text-white rounded-br-xs'
                                : 'bg-gray-100 text-gray-900 rounded-bl-xs border border-gray-200/80'
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">
                              {msg.text}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 mt-1 px-1 text-[10px] text-gray-400">
                            <span>
                              {new Date(msg.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {isMe && (
                              <span>
                                {msg.seen ? (
                                  <CheckCheck
                                    size={13}
                                    className="text-blue-500"
                                  />
                                ) : (
                                  <Check size={13} />
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="flex flex-col items-center justify-center min-h-full py-4 px-2 text-center space-y-3 text-gray-400 w-full">
                      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-blue-50 text-blue-500 flex items-center justify-center shrink-0">
                        <Sparkles className="w-5 h-5 sm:w-6 sm:h-6" />
                      </div>
                      <div className="space-y-1 w-full max-w-xs mx-auto px-2">
                        <p className="text-xs sm:text-sm font-bold text-gray-800 break-words">
                          Message {selectedConversation.shop?.name || 'this store'}
                        </p>
                        <p className="text-[11px] sm:text-xs text-gray-500 leading-relaxed break-words">
                          Ask about product details, pricing, stock, or shipping.
                          Your conversation is saved automatically once you send
                          your first message.
                        </p>
                      </div>

                      {/* Quick Starter Prompts */}
                      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 pt-1 w-full max-w-md px-1">
                        {[
                          'Hi! Is this product currently in stock?',
                          'What is the estimated delivery time?',
                          'Can you share more details about this item?',
                        ].map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => setInputText(prompt)}
                            className="max-w-full px-3 py-1.5 rounded-full bg-white hover:bg-blue-50 border border-gray-200 hover:border-blue-300 text-[11px] font-medium text-gray-700 hover:text-blue-700 transition cursor-pointer shadow-2xs text-center whitespace-normal leading-snug"
                          >
                            {prompt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Seller typing indicator */}
                  {sellerTyping && (
                    <div className="flex items-center gap-2 text-xs text-gray-400 animate-pulse pl-1">
                      <span className="w-2 h-2 rounded-full bg-blue-500" />
                      <span>Store representative is typing...</span>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* Input Bar */}
                <form
                  onSubmit={handleSendMessage}
                  className="p-2.5 sm:p-4 bg-white border-t border-gray-100 flex items-center gap-2 shrink-0"
                >
                  <input
                    type="text"
                    placeholder={`Message ${
                      selectedConversation.shop?.name || 'the store'
                    }...`}
                    value={inputText}
                    onChange={handleInputChange}
                    autoFocus={Boolean(selectedConversation.isDraft)}
                    className="flex-1 min-w-0 px-3 sm:px-4 py-2 sm:py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs sm:text-sm text-gray-800 placeholder-gray-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition"
                  />

                  <button
                    type="submit"
                    disabled={!inputText.trim() || sending}
                    className="px-3.5 sm:px-4 py-2 sm:py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs disabled:cursor-not-allowed shrink-0"
                    aria-label="Send message"
                  >
                    <Send size={15} />
                    <span className="text-xs font-bold hidden sm:inline">
                      {sending ? 'Sending...' : 'Send'}
                    </span>
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3 text-gray-400">
                <div className="w-14 h-14 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center">
                  <MessageSquare size={26} />
                </div>
                <h3 className="font-bold text-sm text-gray-800">
                  Select a Conversation
                </h3>
                <p className="text-xs text-gray-400 max-w-sm">
                  Choose an existing store chat from the left panel, or visit
                  any product and click &quot;Chat with Seller&quot;.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function InboxPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full min-h-[70vh] flex items-center justify-center text-xs text-gray-400 font-poppins">
          Loading messages...
        </div>
      }
    >
      <InboxContent />
    </Suspense>
  );
}
