'use client';

import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axiosInstance from '@/app/utils/axiosInstance';
import { getSocket } from '@/app/utils/socket';

export const useSellerUnreadChatCount = (shopId?: string | null): number => {
  const queryClient = useQueryClient();
  const queryKey = ['seller-unread-chat', shopId];

  const { data: unreadCount = 0 } = useQuery<number>({
    queryKey,
    queryFn: async () => {
      try {
        const res = await axiosInstance.get('/chat/seller/unread-count');
        return Number(res.data?.unreadCount || 0);
      } catch {
        return 0;
      }
    },
    enabled: Boolean(shopId),
    staleTime: 30000,
    refetchInterval: 60000,
  });

  useEffect(() => {
    if (!shopId) return;

    const socket = getSocket();
    socket.emit('join_shop', shopId);

    const handleUnreadUpdate = (payload: { unreadCount?: number }) => {
      if (typeof payload?.unreadCount === 'number') {
        queryClient.setQueryData(queryKey, payload.unreadCount);
      }
    };

    socket.on('chat_unread_count_updated', handleUnreadUpdate);
    return () => {
      socket.off('chat_unread_count_updated', handleUnreadUpdate);
    };
  }, [shopId, queryClient]);

  return shopId ? unreadCount : 0;
};
