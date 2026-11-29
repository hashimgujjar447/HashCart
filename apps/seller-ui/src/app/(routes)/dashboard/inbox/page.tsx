'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Send,
  Search,
  User,
  Check,
  CheckCheck,
  ArrowLeft,
  RotateCcw,
  Sparkles,
  Mail,
  Store,
} from 'lucide-react';
import { useSeller } from '@/app/hooks/useSeller';
import { useQueryClient } from '@tanstack/react-query';
import axiosInstance from '@/app/utils/axiosInstance';
import { getSocket } from '@/app/utils/socket';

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
  user?: {
    id: string;
    name: string;
    email: string;
    avatar?: { url?: string } | any;
  };
}

export default function MerchantInboxPage() {
  const queryClient = useQueryClient();
  const { seller, isLoading: sellerLoading } = useSeller();
  const shopId = seller?.shop?.id;

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] =
    useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [buyerTyping, setBuyerTyping] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // 1. Fetch conversations for this seller's shop
  const fetchConversations = async () => {
    if (!shopId) return;
    setLoadingConvs(true);
    try {
      const res = await axiosInstance.get('/chat/seller-conversations');
      const convList: Conversation[] = res.data?.conversations || [];
      setConversations(convList);

      if (convList.length > 0 && !selectedConversation) {
        setSelectedConversation(convList[0]);
      }
    } catch (err) {
      console.error('Failed to load seller conversations:', err);
    } finally {
      setLoadingConvs(false);
    }
  };

  useEffect(() => {
    if (shopId) {
      fetchConversations();
    }
  }, [shopId]);

  // 2. Fetch messages for active conversation
  useEffect(() => {
    if (!selectedConversation?.id || !shopId) return;

    const fetchMessages = async () => {
      setLoadingMessages(true);
      try {
        const res = await axiosInstance.get(
          `/chat/seller/messages/${selectedConversation.id}`,
        );
        setMessages(res.data?.messages || []);

        // Mark as seen on backend
        await axiosInstance.put(
          `/chat/seller/mark-seen/${selectedConversation.id}`,
        );
        queryClient.invalidateQueries({
          queryKey: ['seller-unread-chat', shopId],
        });

        // Reset local unread counter
        setConversations((prev) =>
          prev.map((c) =>
            c.id === selectedConversation.id ? { ...c, unreadBySeller: 0 } : c,
          ),
        );
      } catch (err) {
        console.error('Failed to fetch messages:', err);
      } finally {
        setLoadingMessages(false);
        setTimeout(scrollToBottom, 80);
      }
    };

    fetchMessages();
  }, [selectedConversation?.id, shopId]);

  // 3. Socket.io Event Setup
  useEffect(() => {
    if (!shopId) return;

    const socket = getSocket();

    // Join shop room
    socket.emit('join_shop', shopId);

    // If conversation active, join room and mark seen
    if (selectedConversation?.id) {
      socket.emit('join_conversation', selectedConversation.id);
      socket.emit('mark_seen', {
        conversationId: selectedConversation.id,
        readerType: 'seller',
        readerId: shopId,
      });
    }

    // New message listener
    const handleNewMessage = (newMessage: Message) => {
      if (newMessage.conversationId === selectedConversation?.id) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMessage.id)) return prev;
          return [...prev, newMessage];
        });
        setTimeout(scrollToBottom, 50);

        if (newMessage.senderType === 'user') {
          socket.emit('mark_seen', {
            conversationId: selectedConversation.id,
            readerType: 'seller',
            readerId: shopId,
          });
        }
      }

      // Update conversations list preview
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === newMessage.conversationId) {
            return {
              ...c,
              lastMessage: newMessage.text,
              lastMessageAt: newMessage.createdAt,
              unreadBySeller:
                newMessage.conversationId === selectedConversation?.id
                  ? 0
                  : c.unreadBySeller + (newMessage.senderType === 'user' ? 1 : 0),
            };
          }
          return c;
        }),
      );
    };

    // Conversation list update listener
    const handleConversationUpdated = (updatedConv: Conversation) => {
      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== updatedConv.id);
        return [updatedConv, ...filtered];
      });
    };

    // Typing indicators
    const handleUserTyping = (data: {
      conversationId: string;
      senderType: string;
    }) => {
      if (
        data.conversationId === selectedConversation?.id &&
        data.senderType === 'user'
      ) {
        setBuyerTyping(true);
      }
    };

    const handleUserStopTyping = (data: { conversationId: string }) => {
      if (data.conversationId === selectedConversation?.id) {
        setBuyerTyping(false);
      }
    };

    const handleMessagesMarkedSeen = (data: {
      conversationId: string;
      readerType: string;
    }) => {
      if (
        data.conversationId === selectedConversation?.id &&
        data.readerType === 'user'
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
      if (selectedConversation?.id) {
        socket.emit('leave_conversation', selectedConversation.id);
      }
    };
  }, [shopId, selectedConversation?.id]);

  // 4. Send Message Handler
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || !selectedConversation?.id || !shopId || sending) return;

    setSending(true);
    setInputText('');

    const socket = getSocket();
    socket.emit('stop_typing', {
      conversationId: selectedConversation.id,
      senderId: shopId,
    });

    try {
      const res = await axiosInstance.post('/chat/seller/send-message', {
        conversationId: selectedConversation.id,
        text: trimmed,
      });

      const sentMsg = res.data?.message;
      if (sentMsg) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === sentMsg.id)) return prev;
          return [...prev, sentMsg];
        });
        setTimeout(scrollToBottom, 50);
      }
    } catch (err) {
      console.error('Failed to send merchant reply:', err);
    } finally {
      setSending(false);
    }
  };

  // 5. Input change with debounced typing signal
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);
    if (!selectedConversation?.id || !shopId) return;

    const socket = getSocket();
    socket.emit('typing', {
      conversationId: selectedConversation.id,
      senderId: shopId,
      senderName: seller?.shop?.name || 'Store Support',
      senderType: 'seller',
    });

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('stop_typing', {
        conversationId: selectedConversation.id,
        senderId: shopId,
      });
    }, 1500);
  };

  const filteredConversations = conversations.filter((c) =>
    c.user?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.user?.email?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  if (sellerLoading) {
    return (
      <div className="w-full max-w-[1400px] mx-auto py-8 px-4 text-white space-y-4">
        <div className="h-8 w-60 bg-slate-800 rounded animate-pulse" />
        <div className="h-[650px] bg-slate-800/40 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!shopId) {
    return (
      <div className="w-full max-w-lg mx-auto py-16 px-4 text-center space-y-4 text-white">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
          <Store className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold">Shop Profile Required</h2>
        <p className="text-xs text-slate-400">
          Please complete your store profile in shop settings before accessing
          customer messages.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1400px] mx-auto py-3 sm:py-6 px-2.5 sm:px-6 space-y-3 sm:space-y-6 overflow-x-hidden">
      {/* Page Header */}
      <div
        className={`${
          selectedConversation ? 'hidden md:flex' : 'flex'
        } flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
            <MessageSquare className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2 flex-wrap">
              <span>Customer Inquiries</span>
              <span className="text-[10px] sm:text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400">
                Live Chat
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Direct real-time conversations with shoppers inquiring about your
              products
            </p>
          </div>
        </div>

        <button
          onClick={fetchConversations}
          className="self-start sm:self-auto p-2.5 rounded-xl bg-slate-800/60 hover:bg-slate-700/60 border border-slate-700 text-slate-300 transition cursor-pointer shrink-0"
          title="Refresh messages"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Main Inbox Box */}
      <div className="w-full bg-[#0c121e] rounded-2xl border border-slate-800 shadow-xl overflow-hidden flex h-[calc(100dvh-130px)] min-h-[440px] sm:h-[640px] md:h-[680px]">
        {/* Left Column: Customer Conversations List */}
        <div
          className={`w-full md:w-[360px] lg:w-[400px] min-w-0 border-r border-slate-800 flex flex-col bg-[#0c121e] shrink-0 ${
            selectedConversation ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* Search bar */}
          <div className="p-4 border-b border-slate-800">
            <div className="relative">
              <input
                type="text"
                placeholder="Search customers by name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-blue-500 transition"
              />
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* Conversations Scrollable List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
            {loadingConvs ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 animate-pulse"
                  >
                    <div className="w-11 h-11 bg-slate-800 rounded-full shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="w-28 h-3.5 bg-slate-800 rounded" />
                      <div className="w-40 h-2.5 bg-slate-800/60 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredConversations.length > 0 ? (
              filteredConversations.map((conv) => {
                const isSelected = selectedConversation?.id === conv.id;
                const avatarUrl = conv.user?.avatar?.url || conv.user?.avatar;

                return (
                  <button
                    key={conv.id}
                    onClick={() => setSelectedConversation(conv)}
                    className={`w-full p-4 flex items-start gap-3 transition-colors text-left cursor-pointer ${
                      isSelected
                        ? 'bg-slate-800/80 border-l-4 border-blue-500'
                        : 'hover:bg-slate-900/40'
                    }`}
                  >
                    <div className="relative shrink-0">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={conv.user?.name || 'Customer'}
                          className="w-11 h-11 rounded-full object-cover bg-slate-800 border border-slate-700"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center font-bold text-sm">
                          {conv.user?.name ? conv.user.name.charAt(0) : <User size={18} />}
                        </div>
                      )}
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-[#0c121e] rounded-full" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <h4 className="font-bold text-xs sm:text-sm text-white truncate">
                          {conv.user?.name || 'Customer'}
                        </h4>
                        <span className="text-[10px] text-slate-500 shrink-0">
                          {conv.lastMessageAt
                            ? new Date(conv.lastMessageAt).toLocaleTimeString(
                                [],
                                {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                },
                              )
                            : ''}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400 truncate mt-0.5">
                        {conv.lastMessage || 'New inquiry started'}
                      </p>
                    </div>

                    {conv.unreadBySeller > 0 && (
                      <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white shrink-0">
                        {conv.unreadBySeller}
                      </span>
                    )}
                  </button>
                );
              })
            ) : (
              <div className="p-8 text-center space-y-2 text-slate-500">
                <div className="w-10 h-10 rounded-full bg-slate-800/80 flex items-center justify-center mx-auto text-slate-400">
                  <Mail size={18} />
                </div>
                <h4 className="text-xs font-semibold text-slate-300">
                  No Customer Inquiries
                </h4>
                <p className="text-[11px] max-w-xs mx-auto">
                  When customers click "Chat with Seller" from your product
                  cards, their messages will arrive here.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Chat Window */}
        <div
          className={`flex-1 min-w-0 w-full flex flex-col bg-[#080d17] ${
            !selectedConversation ? 'hidden md:flex' : 'flex'
          }`}
        >
          {selectedConversation ? (
            <>
              {/* Chat Top Bar */}
              <div className="p-3 sm:p-4 bg-[#0c121e] border-b border-slate-800 flex items-center justify-between gap-2 sm:gap-3 min-w-0">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setSelectedConversation(null)}
                    className="p-1.5 -ml-1 text-slate-400 hover:text-white md:hidden cursor-pointer shrink-0"
                    aria-label="Back to customer list"
                  >
                    <ArrowLeft size={18} />
                  </button>

                  <div className="relative shrink-0">
                    {selectedConversation.user?.avatar?.url ||
                    selectedConversation.user?.avatar ? (
                      <img
                        src={
                          selectedConversation.user?.avatar?.url ||
                          selectedConversation.user?.avatar
                        }
                        alt=""
                        className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover bg-slate-800 border border-slate-700"
                      />
                    ) : (
                      <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center font-bold text-sm">
                        {selectedConversation.user?.name ? (
                          selectedConversation.user.name.charAt(0)
                        ) : (
                          <User size={16} />
                        )}
                      </div>
                    )}
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-[#0c121e] rounded-full" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-xs sm:text-sm text-white truncate">
                      {selectedConversation.user?.name || 'Customer'}
                    </h3>
                    <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] text-slate-400 min-w-0">
                      <span className="truncate">
                        {selectedConversation.user?.email}
                      </span>
                      <span className="shrink-0">•</span>
                      <span className="text-emerald-400 whitespace-nowrap shrink-0">
                        Active Shopper
                      </span>
                    </div>
                  </div>
                </div>

                <div className="hidden sm:inline-flex px-3 py-1 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-300 shrink-0 whitespace-nowrap">
                  Buyer Inquiry
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6 space-y-3 bg-[#080d17]">
                {loadingMessages ? (
                  <div className="flex items-center justify-center h-full text-xs text-slate-500">
                    Loading conversation history...
                  </div>
                ) : messages.length > 0 ? (
                  messages.map((msg) => {
                    const isMerchant = msg.senderType === 'seller';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isMerchant ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed shadow-sm ${
                            isMerchant
                              ? 'bg-blue-600 text-white rounded-br-xs'
                              : 'bg-slate-800 text-slate-100 border border-slate-700/80 rounded-bl-xs'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">
                            {msg.text}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 mt-1 px-1 text-[10px] text-slate-500">
                          <span>
                            {new Date(msg.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {isMerchant && (
                            <span>
                              {msg.seen ? (
                                <CheckCheck
                                  size={13}
                                  className="text-blue-400"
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
                  <div className="flex flex-col items-center justify-center h-full text-center space-y-2 text-slate-500">
                    <Sparkles className="w-8 h-8 text-blue-400" />
                    <p className="text-xs font-medium text-slate-300">
                      Direct channel with{' '}
                      {selectedConversation.user?.name || 'this customer'}
                    </p>
                    <p className="text-[11px] text-slate-500 max-w-xs">
                      Reply promptly to answer questions, recommend alternatives,
                      or provide custom bundle discounts.
                    </p>
                  </div>
                )}

                {/* Buyer typing indicator */}
                {buyerTyping && (
                  <div className="flex items-center gap-2 text-xs text-slate-400 animate-pulse pl-1">
                    <span className="w-2 h-2 rounded-full bg-blue-400" />
                    <span>Customer is typing...</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Input Bar */}
              <form
                onSubmit={handleSendMessage}
                className="p-2.5 sm:p-4 bg-[#0c121e] border-t border-slate-800 flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  placeholder="Type your merchant reply..."
                  value={inputText}
                  onChange={handleInputChange}
                  className="flex-1 min-w-0 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-white placeholder-slate-500 text-xs sm:text-sm focus:outline-none focus:border-blue-500 transition"
                />

                <button
                  type="submit"
                  disabled={!inputText.trim() || sending}
                  className="px-3.5 sm:px-4 py-2 sm:py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-600 text-white rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm disabled:cursor-not-allowed shrink-0"
                  aria-label="Send reply"
                >
                  <Send size={15} />
                  <span className="text-xs font-bold hidden sm:inline">
                    Reply
                  </span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3 text-slate-500">
              <div className="w-14 h-14 rounded-2xl bg-slate-800/50 flex items-center justify-center text-blue-400">
                <MessageSquare size={26} />
              </div>
              <h3 className="font-bold text-sm text-slate-200">
                Select a Customer Conversation
              </h3>
              <p className="text-xs text-slate-500 max-w-sm">
                Choose a customer from the left column to view inquiries and
                respond in real-time.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
