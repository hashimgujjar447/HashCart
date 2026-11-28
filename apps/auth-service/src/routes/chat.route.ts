import { Router } from 'express';
import {
  getOrCreateConversation,
  getUserConversations,
  getSellerConversations,
  getMessages,
  sendMessage,
  markMessagesSeen,
  getUnreadCount,
  getShopPreview,
} from '../controller/chat.controller';
import { isAuthenticated } from '../../../../packages/middleware/isAuthenticated.middleware';
import { isSeller } from '../../../../packages/middleware/authorizeRoles';

const chatRouter = Router();

chatRouter.get('/shop-preview/:shopId', getShopPreview);
chatRouter.post('/get-or-create', isAuthenticated, getOrCreateConversation);
chatRouter.get('/user-conversations', isAuthenticated, getUserConversations);
chatRouter.get(
  '/seller-conversations',
  isAuthenticated,
  isSeller,
  getSellerConversations,
);
chatRouter.get('/messages/:conversationId', isAuthenticated, getMessages);
chatRouter.post('/send-message', isAuthenticated, sendMessage);
chatRouter.put('/mark-seen/:conversationId', isAuthenticated, markMessagesSeen);
chatRouter.get('/unread-count', isAuthenticated, getUnreadCount);

// Explicit seller-scoped routes so middleware always resolves sellerAccessToken
chatRouter.get(
  '/seller/messages/:conversationId',
  isAuthenticated,
  isSeller,
  getMessages,
);
chatRouter.post(
  '/seller/send-message',
  isAuthenticated,
  isSeller,
  sendMessage,
);
chatRouter.put(
  '/seller/mark-seen/:conversationId',
  isAuthenticated,
  isSeller,
  markMessagesSeen,
);
chatRouter.get(
  '/seller/unread-count',
  isAuthenticated,
  isSeller,
  getUnreadCount,
);

export default chatRouter;
