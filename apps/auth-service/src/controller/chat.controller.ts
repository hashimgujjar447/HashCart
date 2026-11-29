import { Request, Response, NextFunction } from 'express';
import prisma from '../../../../packages/libs/prisma/index.js';
import {
  broadcastNewMessage,
  broadcastUnreadCountChanged,
} from '../socket';

/**
 * Get or create a conversation between a Customer and a Shop
 */
export const getOrCreateConversation = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const isUser = req.role === 'user';
    const isSeller = req.role === 'seller';

    let userId = '';
    let shopId = '';

    if (isUser) {
      userId = req.user?.id || '';
      shopId = String(req.body.shopId || '');

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Unauthorized: User not found',
        });
      }

      if (!shopId) {
        return res.status(400).json({
          success: false,
          message: 'shopId is required to start a conversation',
        });
      }

      // Verify shop exists
      const shop = await prisma.shops.findUnique({
        where: { id: shopId },
      });

      if (!shop) {
        return res.status(404).json({
          success: false,
          message: 'Shop not found',
        });
      }
    } else if (isSeller) {
      shopId = req.seller?.shop?.id || '';
      userId = String(req.body.userId || '');

      if (!shopId) {
        return res.status(400).json({
          success: false,
          message: 'Seller must have an active shop to chat',
        });
      }

      if (!userId) {
        return res.status(400).json({
          success: false,
          message: 'userId is required to start a conversation',
        });
      }
    } else {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized caller',
      });
    }

    // Check for existing conversation
    let conversation = await prisma.conversations.findUnique({
      where: {
        userId_shopId: {
          userId,
          shopId,
        },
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
            ratings: true,
          },
        },
      },
    });

    // If not found, create new conversation
    if (!conversation) {
      conversation = await prisma.conversations.create({
        data: {
          userId,
          shopId,
          lastMessage: '',
          lastMessageAt: new Date(),
          unreadByUser: 0,
          unreadBySeller: 0,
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
              ratings: true,
            },
          },
        },
      });
    }

    return res.status(200).json({
      success: true,
      conversation,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Get all conversations for the authenticated customer
 */
export const getUserConversations = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized',
      });
    }

    const conversations = await prisma.conversations.findMany({
      where: {
        userId,
        messages: { some: {} },
      },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        shop: {
          select: {
            id: true,
            name: true,
            avatar: true,
            address: true,
            ratings: true,
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      conversations,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Get all conversations for the authenticated seller's shop
 */
export const getSellerConversations = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const shopId = req.seller?.shop?.id;
    if (!shopId) {
      return res.status(400).json({
        success: false,
        message: 'Seller shop not found',
      });
    }

    const conversations = await prisma.conversations.findMany({
      where: {
        shopId,
        messages: { some: {} },
      },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatar: true,
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      conversations,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Get all messages for a specific conversation
 */
export const getMessages = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const conversationId = String(req.params.conversationId || '');

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        message: 'conversationId is required',
      });
    }

    const conversation = await prisma.conversations.findUnique({
      where: { id: conversationId },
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
            ratings: true,
          },
        },
      },
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found',
      });
    }

    // Check caller permission
    const isAuthorized =
      (req.role === 'user' && req.user?.id === conversation.userId) ||
      (req.role === 'seller' && req.seller?.shop?.id === conversation.shopId);

    if (!isAuthorized) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You are not a participant in this conversation',
      });
    }

    const messages = await prisma.messages.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
    });

    return res.status(200).json({
      success: true,
      conversation,
      messages,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Send a message within a conversation (REST fallback + triggers socket broadcast)
 */
export const sendMessage = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const { conversationId, shopId, text } = req.body;

    if (!text || !String(text).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Message text is required',
      });
    }

    const trimmedText = String(text).trim();
    const isUser = req.role === 'user';
    const senderType: 'user' | 'seller' = isUser ? 'user' : 'seller';
    const senderId = (isUser ? req.user?.id : req.seller?.shop?.id) || '';

    let conversation: any = null;

    if (conversationId && !String(conversationId).startsWith('draft_')) {
      conversation = await prisma.conversations.findUnique({
        where: { id: String(conversationId) },
      });
    } else if (shopId && isUser && req.user?.id) {
      const targetShopId = String(shopId);
      const shop = await prisma.shops.findUnique({
        where: { id: targetShopId },
      });
      if (!shop) {
        return res.status(404).json({
          success: false,
          message: 'Shop not found',
        });
      }

      conversation = await prisma.conversations.findUnique({
        where: {
          userId_shopId: {
            userId: req.user.id,
            shopId: targetShopId,
          },
        },
      });

      if (!conversation) {
        conversation = await prisma.conversations.create({
          data: {
            userId: req.user.id,
            shopId: targetShopId,
            lastMessage: trimmedText,
            lastMessageAt: new Date(),
            unreadByUser: 0,
            unreadBySeller: 0,
          },
        });
      }
    }

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found (provide conversationId or shopId)',
      });
    }

    // Check authorization
    const isAuthorized =
      (isUser && req.user?.id === conversation.userId) ||
      (!isUser && req.seller?.shop?.id === conversation.shopId);

    if (!isAuthorized) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You cannot send messages in this conversation',
      });
    }

    const message = await prisma.messages.create({
      data: {
        conversationId: conversation.id,
        senderType,
        senderId,
        text: trimmedText,
        seen: false,
      },
    });

    const recipientWasRead = isUser
      ? (conversation.unreadBySeller || 0) === 0
      : (conversation.unreadByUser || 0) === 0;

    // Update conversation metadata and unread counters
    const updatedConversation = await prisma.conversations.update({
      where: { id: conversation.id },
      data: {
        lastMessage: trimmedText,
        lastMessageAt: new Date(),
        unreadBySeller: isUser
          ? { increment: 1 }
          : conversation.unreadBySeller,
        unreadByUser: !isUser ? { increment: 1 } : conversation.unreadByUser,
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
            ratings: true,
          },
        },
      },
    });

    // Broadcast in real-time over Socket.io
    broadcastNewMessage(conversation.id, message, updatedConversation, {
      notifyFirstUnread: recipientWasRead,
      senderType,
      text: trimmedText,
    });

    return res.status(201).json({
      success: true,
      message,
      conversation: updatedConversation,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Mark messages in a conversation as seen
 */
export const markMessagesSeen = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const conversationId = String(req.params.conversationId || '');

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        message: 'conversationId is required',
      });
    }

    const conversation = await prisma.conversations.findUnique({
      where: { id: conversationId },
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found',
      });
    }

    const isUser = req.role === 'user';

    // Mark opposite sender's messages as seen
    await prisma.messages.updateMany({
      where: {
        conversationId,
        senderType: isUser ? 'seller' : 'user',
        seen: false,
      },
      data: {
        seen: true,
      },
    });

    // Reset unread counter for reader
    await prisma.conversations.update({
      where: { id: conversationId },
      data: isUser ? { unreadByUser: 0 } : { unreadBySeller: 0 },
    });

    void broadcastUnreadCountChanged(
      isUser ? 'user' : 'seller',
      isUser ? conversation.userId : conversation.shopId,
    );

    return res.status(200).json({
      success: true,
      message: 'Messages marked as seen',
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Get total unread message count for notification badges
 */
export const getUnreadCount = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const isUser = req.role === 'user';
    let totalUnread = 0;

    if (isUser && req.user?.id) {
      const convs = await prisma.conversations.findMany({
        where: { userId: req.user.id },
        select: { unreadByUser: true },
      });
      totalUnread = convs.reduce((acc, c) => acc + (c.unreadByUser || 0), 0);
    } else if (req.seller?.shop?.id) {
      const convs = await prisma.conversations.findMany({
        where: { shopId: req.seller.shop.id },
        select: { unreadBySeller: true },
      });
      totalUnread = convs.reduce((acc, c) => acc + (c.unreadBySeller || 0), 0);
    }

    return res.status(200).json({
      success: true,
      unreadCount: totalUnread,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Lightweight shop metadata for starting a draft conversation
 */
export const getShopPreview = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const shopId = String(req.params.shopId || '');
    if (!shopId) {
      return res.status(400).json({
        success: false,
        message: 'shopId is required',
      });
    }

    const shop = await prisma.shops.findUnique({
      where: { id: shopId },
      select: {
        id: true,
        name: true,
        avatar: true,
        address: true,
        ratings: true,
      },
    });

    if (!shop) {
      return res.status(404).json({
        success: false,
        message: 'Shop not found',
      });
    }

    return res.status(200).json({
      success: true,
      shop,
    });
  } catch (error) {
    return next(error);
  }
};
