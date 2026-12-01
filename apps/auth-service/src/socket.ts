import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HTTPServer } from 'http';
import prisma from '../../../packages/libs/prisma/index.js';
import { redisClient } from '../../../packages/redis/redis.js';
import {
  NOTIFICATION_CHANNEL,
  NotificationRecipientType,
  registerLocalNotificationEmitter,
  createNotification,
} from '../../../packages/utils/notifications/index.js';
import { corsOriginValidator } from '../../../packages/utils/cors/index.js';

let io: SocketIOServer | null = null;
let redisSubscriberStarted = false;

const emitNotificationToSocketRoom = (
  recipientType: NotificationRecipientType,
  recipientId: string,
  notification: any,
) => {
  if (!io || !recipientId || !notification) return;
  const room =
    recipientType === 'seller'
      ? `shop_${recipientId}`
      : `user_${recipientId}`;
  io.to(room).emit('new_notification', notification);
};

const initNotificationRedisBridge = async () => {
  if (redisSubscriberStarted || !redisClient.isOpen) return;
  redisSubscriberStarted = true;

  try {
    const subscriber = redisClient.duplicate();
    let lastSubErrorAt = 0;
    let lastSubErrorMessage = '';

    subscriber.on('error', (err) => {
      const message = err?.message || String(err);
      const now = Date.now();
      if (message !== lastSubErrorMessage || now - lastSubErrorAt >= 30000) {
        lastSubErrorAt = now;
        lastSubErrorMessage = message;
        console.warn('[Notification Bridge] Redis subscriber error:', message);
      }
    });

    subscriber.on('ready', () => {
      if (lastSubErrorAt > 0) {
        lastSubErrorAt = 0;
        lastSubErrorMessage = '';
        console.log('[Notification Bridge] Redis subscriber reconnected and ready');
      }
    });
    await subscriber.connect();
    await subscriber.subscribe(NOTIFICATION_CHANNEL, (rawPayload: string) => {
      try {
        const parsed = JSON.parse(rawPayload);
        if (parsed?.recipientType && parsed?.recipientId && parsed?.notification) {
          emitNotificationToSocketRoom(
            parsed.recipientType,
            parsed.recipientId,
            parsed.notification,
          );
        }
      } catch (parseErr) {
        console.warn('[Notification Bridge] Failed to parse payload:', parseErr);
      }
    });
    console.log('Notification Redis Pub/Sub bridge listening');
  } catch (err) {
    redisSubscriberStarted = false;
    console.warn('[Notification Bridge] Failed to start Redis subscriber:', err);
  }
};

// Track online entities: id -> Set of socketIds
const onlineUsers = new Map<string, Set<string>>();
const onlineShops = new Map<string, Set<string>>();

export const initSocket = (server: HTTPServer): SocketIOServer => {
  io = new SocketIOServer(server, {
    cors: {
      origin: corsOriginValidator,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  io.on('connection', (socket: Socket) => {
    // 1. Join Personal User Room
    socket.on('join_user', (userId: string) => {
      if (!userId) return;
      socket.join(`user_${userId}`);
      if (!onlineUsers.has(userId)) {
        onlineUsers.set(userId, new Set());
      }
      onlineUsers.get(userId)!.add(socket.id);
      io?.emit('user_status_change', { userId, status: 'online' });
    });

    // 2. Join Personal Shop/Merchant Room
    socket.on('join_shop', (shopId: string) => {
      if (!shopId) return;
      socket.join(`shop_${shopId}`);
      if (!onlineShops.has(shopId)) {
        onlineShops.set(shopId, new Set());
      }
      onlineShops.get(shopId)!.add(socket.id);
      io?.emit('shop_status_change', { shopId, status: 'online' });
    });

    // 3. Join Specific Conversation Room
    socket.on('join_conversation', (conversationId: string) => {
      if (!conversationId) return;
      socket.join(`conv_${conversationId}`);
    });

    // 4. Leave Conversation Room
    socket.on('leave_conversation', (conversationId: string) => {
      if (!conversationId) return;
      socket.leave(`conv_${conversationId}`);
    });

    // 5. Typing Indicators
    socket.on(
      'typing',
      (data: {
        conversationId: string;
        senderId: string;
        senderName?: string;
        senderType: 'user' | 'seller';
      }) => {
        if (!data.conversationId) return;
        socket.to(`conv_${data.conversationId}`).emit('user_typing', data);
      },
    );

    socket.on(
      'stop_typing',
      (data: { conversationId: string; senderId: string }) => {
        if (!data.conversationId) return;
        socket.to(`conv_${data.conversationId}`).emit('user_stop_typing', data);
      },
    );

    // 6. Direct Socket Message Sending
    socket.on(
      'send_message',
      async (data: {
        conversationId: string;
        senderId: string;
        senderType: 'user' | 'seller';
        text: string;
      }) => {
        try {
          const { conversationId, senderId, senderType, text } = data;
          if (!conversationId || !text?.trim()) return;

          const conversation = await prisma.conversations.findUnique({
            where: { id: conversationId },
          });

          if (!conversation) return;

          const createdMessage = await prisma.messages.create({
            data: {
              conversationId,
              senderId,
              senderType,
              text: text.trim(),
              seen: false,
            },
          });

          const isUser = senderType === 'user';
          const recipientWasRead = isUser
            ? (conversation.unreadBySeller || 0) === 0
            : (conversation.unreadByUser || 0) === 0;

          const updatedConversation = await prisma.conversations.update({
            where: { id: conversationId },
            data: {
              lastMessage: text.trim(),
              lastMessageAt: new Date(),
              unreadBySeller: isUser
                ? { increment: 1 }
                : conversation.unreadBySeller,
              unreadByUser: !isUser
                ? { increment: 1 }
                : conversation.unreadByUser,
            },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  avatar: true,
                },
              },
              shop: {
                select: {
                  id: true,
                  name: true,
                  avatar: true,
                  address: true,
                },
              },
            },
          });

          broadcastNewMessage(
            conversationId,
            createdMessage,
            updatedConversation,
            {
              notifyFirstUnread: recipientWasRead,
              senderType,
              text: text.trim(),
            },
          );
        } catch (error) {
          console.error('Socket send_message error:', error);
          socket.emit('message_error', { message: 'Failed to send message' });
        }
      },
    );

    // 7. Mark Messages as Seen
    socket.on(
      'mark_seen',
      async (data: {
        conversationId: string;
        readerType: 'user' | 'seller';
        readerId: string;
      }) => {
        try {
          const { conversationId, readerType } = data;
          if (!conversationId) return;

          const isUser = readerType === 'user';

          await prisma.messages.updateMany({
            where: {
              conversationId,
              senderType: isUser ? 'seller' : 'user',
              seen: false,
            },
            data: { seen: true },
          });

          const updatedConv = await prisma.conversations.update({
            where: { id: conversationId },
            data: isUser ? { unreadByUser: 0 } : { unreadBySeller: 0 },
            select: { userId: true, shopId: true },
          });

          io?.to(`conv_${conversationId}`).emit('messages_marked_seen', {
            conversationId,
            readerType,
          });

          void broadcastUnreadCountChanged(
            readerType,
            isUser ? updatedConv.userId : updatedConv.shopId,
          );
        } catch (error) {
          console.error('Socket mark_seen error:', error);
        }
      },
    );

    // 8. Disconnect Cleanup
    socket.on('disconnect', () => {
      // Clean up user
      for (const [userId, sockets] of onlineUsers.entries()) {
        if (sockets.has(socket.id)) {
          sockets.delete(socket.id);
          if (sockets.size === 0) {
            onlineUsers.delete(userId);
            io?.emit('user_status_change', { userId, status: 'offline' });
          }
        }
      }

      // Clean up shop
      for (const [shopId, sockets] of onlineShops.entries()) {
        if (sockets.has(socket.id)) {
          sockets.delete(socket.id);
          if (sockets.size === 0) {
            onlineShops.delete(shopId);
            io?.emit('shop_status_change', { shopId, status: 'offline' });
          }
        }
      }
    });
  });

  registerLocalNotificationEmitter(emitNotificationToSocketRoom);
  void initNotificationRedisBridge();

  console.log('Socket.io server initialized successfully on auth-service');
  return io;
};

export const getIO = (): SocketIOServer | null => io;

export const broadcastUnreadCountChanged = async (
  recipientType: 'user' | 'seller',
  recipientId: string,
) => {
  if (!io || !recipientId) return;
  try {
    let unreadCount = 0;
    if (recipientType === 'user') {
      const convs = await prisma.conversations.findMany({
        where: { userId: recipientId },
        select: { unreadByUser: true },
      });
      unreadCount = convs.reduce((sum, c) => sum + (c.unreadByUser || 0), 0);
      io.to(`user_${recipientId}`).emit('chat_unread_count_updated', {
        unreadCount,
      });
    } else {
      const convs = await prisma.conversations.findMany({
        where: { shopId: recipientId },
        select: { unreadBySeller: true },
      });
      unreadCount = convs.reduce((sum, c) => sum + (c.unreadBySeller || 0), 0);
      io.to(`shop_${recipientId}`).emit('chat_unread_count_updated', {
        unreadCount,
      });
    }
  } catch (err) {
    console.warn('[Socket] Failed to broadcast unread count:', err);
  }
};

export const broadcastNewMessage = (
  conversationId: string,
  message: any,
  conversation: any,
  notifyOptions?: {
    notifyFirstUnread?: boolean;
    senderType?: 'user' | 'seller';
    text?: string;
  },
) => {
  if (io) {
    io.to(`conv_${conversationId}`).emit('new_message', message);
    io.to(`user_${conversation.userId}`).emit(
      'conversation_updated',
      conversation,
    );
    io.to(`shop_${conversation.shopId}`).emit(
      'conversation_updated',
      conversation,
    );

    const isFromUser =
      (notifyOptions?.senderType || message?.senderType) === 'user';
    void broadcastUnreadCountChanged(
      isFromUser ? 'seller' : 'user',
      isFromUser ? conversation.shopId : conversation.userId,
    );
  }

  if (notifyOptions?.notifyFirstUnread && notifyOptions.senderType) {
    const isFromUser = notifyOptions.senderType === 'user';
    const preview = (notifyOptions.text || message?.text || '').slice(0, 80);
    if (isFromUser) {
      void createNotification({
        recipientType: 'seller',
        recipientId: conversation.shopId,
        title: `New message from ${conversation.user?.name || 'Customer'}`,
        message: preview,
        type: 'message',
        redirectLink: '/dashboard/inbox',
        metadata: { conversationId },
      });
    } else {
      void createNotification({
        recipientType: 'user',
        recipientId: conversation.userId,
        title: `New reply from ${conversation.shop?.name || 'Store'}`,
        message: preview,
        type: 'message',
        redirectLink: `/inbox?shopId=${conversation.shopId}`,
        metadata: { conversationId, shopId: conversation.shopId },
      });
    }
  }
};
