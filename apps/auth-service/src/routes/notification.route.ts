import { Router } from 'express';
import {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
} from '../controller/notification.controller';
import { isAuthenticated } from '../../../../packages/middleware/isAuthenticated.middleware';
import { isSeller } from '../../../../packages/middleware/authorizeRoles';

const notificationRouter = Router();

// Customer-scoped routes
notificationRouter.get('/', isAuthenticated, getNotifications);
notificationRouter.put(
  '/mark-read/:id',
  isAuthenticated,
  markNotificationAsRead,
);
notificationRouter.put(
  '/mark-all-read',
  isAuthenticated,
  markAllNotificationsAsRead,
);
notificationRouter.delete('/:id', isAuthenticated, deleteNotification);

// Explicit seller-scoped routes so middleware always resolves sellerAccessToken
notificationRouter.get('/seller', isAuthenticated, isSeller, getNotifications);
notificationRouter.put(
  '/seller/mark-read/:id',
  isAuthenticated,
  isSeller,
  markNotificationAsRead,
);
notificationRouter.put(
  '/seller/mark-all-read',
  isAuthenticated,
  isSeller,
  markAllNotificationsAsRead,
);
notificationRouter.delete(
  '/seller/:id',
  isAuthenticated,
  isSeller,
  deleteNotification,
);

export default notificationRouter;
