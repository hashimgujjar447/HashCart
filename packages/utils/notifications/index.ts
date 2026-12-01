import prisma from '../../libs/prisma/index.js';
import { redisClient } from '../../redis/redis.js';

export const NOTIFICATION_CHANNEL = 'hashcart:notifications';

export type NotificationRecipientType = 'user' | 'seller';
export type NotificationCategory =
  | 'order'
  | 'review'
  | 'message'
  | 'follow'
  | 'system';

export interface CreateNotificationInput {
  recipientType: NotificationRecipientType;
  recipientId: string;
  title: string;
  message: string;
  type?: NotificationCategory;
  redirectLink?: string;
  metadata?: Record<string, any>;
}

type LocalEmitterFn = (
  recipientType: NotificationRecipientType,
  recipientId: string,
  notification: any,
) => void;

let localEmitter: LocalEmitterFn | null = null;

/**
 * Registers an in-process Socket.io fallback emitter (used inside auth-service
 * if Redis Pub/Sub is unavailable).
 */
export const registerLocalNotificationEmitter = (fn: LocalEmitterFn) => {
  localEmitter = fn;
};

/**
 * Persists a notification in MongoDB and broadcasts it over Redis Pub/Sub
 * (or local Socket.io fallback) so connected headers update in real time.
 */
export const createNotification = async (
  input: CreateNotificationInput,
): Promise<any | null> => {
  try {
    if (!input.recipientId || !input.title || !input.message) {
      return null;
    }

    const notification = await prisma.notifications.create({
      data: {
        recipientType: input.recipientType,
        recipientId: input.recipientId,
        title: input.title,
        message: input.message,
        type: input.type || 'order',
        redirectLink: input.redirectLink || null,
        isRead: false,
        metadata: input.metadata || undefined,
      },
    });

    if (redisClient.isReady) {
      try {
        await redisClient.publish(
          NOTIFICATION_CHANNEL,
          JSON.stringify({
            recipientType: input.recipientType,
            recipientId: input.recipientId,
            notification,
          }),
        );
        return notification;
      } catch (pubError) {
        console.warn(
          '[Notification] Redis publish failed, falling back to local emitter:',
          pubError instanceof Error ? pubError.message : pubError,
        );
      }
    }

    if (localEmitter) {
      localEmitter(input.recipientType, input.recipientId, notification);
    }

    return notification;
  } catch (error) {
    console.warn('[Notification] Failed to create notification:', error);
    return null;
  }
};
