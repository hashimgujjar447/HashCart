import { Request, Response, NextFunction } from 'express';
import prisma from '../../../../packages/libs/prisma/index.js';

interface RecipientTarget {
  recipientType: 'user' | 'seller';
  recipientId: string;
}

const resolveRecipientTarget = (req: Request): RecipientTarget | null => {
  if (req.role === 'seller' && req.seller?.shop?.id) {
    return { recipientType: 'seller', recipientId: req.seller.shop.id };
  }
  if (req.role === 'user' && req.user?.id) {
    return { recipientType: 'user', recipientId: req.user.id };
  }
  return null;
};

/**
 * Fetch notifications and unread count for the authenticated user or seller shop
 */
export const getNotifications = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const target = resolveRecipientTarget(req);
    if (!target) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: Valid user or seller shop session required',
      });
    }

    const limitParam = Number(req.query.limit || 30);
    const limit =
      Number.isFinite(limitParam) && limitParam > 0 && limitParam <= 100
        ? limitParam
        : 30;
    const unreadOnly = req.query.filter === 'unread';

    const baseWhere = {
      recipientType: target.recipientType,
      recipientId: target.recipientId,
    };

    const [notifications, unreadCount] = await Promise.all([
      prisma.notifications.findMany({
        where: unreadOnly ? { ...baseWhere, isRead: false } : baseWhere,
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      prisma.notifications.count({
        where: { ...baseWhere, isRead: false },
      }),
    ]);

    return res.status(200).json({
      success: true,
      notifications,
      unreadCount,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Mark a single notification as read
 */
export const markNotificationAsRead = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const target = resolveRecipientTarget(req);
    if (!target) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized',
      });
    }

    const notificationId = String(req.params.id || '');
    if (!notificationId) {
      return res.status(400).json({
        success: false,
        message: 'Notification ID is required',
      });
    }

    const existing = await prisma.notifications.findUnique({
      where: { id: notificationId },
    });

    if (
      !existing ||
      existing.recipientType !== target.recipientType ||
      existing.recipientId !== target.recipientId
    ) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found',
      });
    }

    const updated = existing.isRead
      ? existing
      : await prisma.notifications.update({
          where: { id: notificationId },
          data: { isRead: true },
        });

    const unreadCount = await prisma.notifications.count({
      where: {
        recipientType: target.recipientType,
        recipientId: target.recipientId,
        isRead: false,
      },
    });

    return res.status(200).json({
      success: true,
      notification: updated,
      unreadCount,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Mark all notifications for the current user or shop as read
 */
export const markAllNotificationsAsRead = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const target = resolveRecipientTarget(req);
    if (!target) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized',
      });
    }

    await prisma.notifications.updateMany({
      where: {
        recipientType: target.recipientType,
        recipientId: target.recipientId,
        isRead: false,
      },
      data: { isRead: true },
    });

    return res.status(200).json({
      success: true,
      unreadCount: 0,
      message: 'All notifications marked as read',
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Delete a single notification
 */
export const deleteNotification = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<any> => {
  try {
    const target = resolveRecipientTarget(req);
    if (!target) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized',
      });
    }

    const notificationId = String(req.params.id || '');
    if (!notificationId) {
      return res.status(400).json({
        success: false,
        message: 'Notification ID is required',
      });
    }

    const existing = await prisma.notifications.findUnique({
      where: { id: notificationId },
    });

    if (
      !existing ||
      existing.recipientType !== target.recipientType ||
      existing.recipientId !== target.recipientId
    ) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found',
      });
    }

    await prisma.notifications.delete({
      where: { id: notificationId },
    });

    const unreadCount = await prisma.notifications.count({
      where: {
        recipientType: target.recipientType,
        recipientId: target.recipientId,
        isRead: false,
      },
    });

    return res.status(200).json({
      success: true,
      unreadCount,
      message: 'Notification removed',
    });
  } catch (error) {
    return next(error);
  }
};
