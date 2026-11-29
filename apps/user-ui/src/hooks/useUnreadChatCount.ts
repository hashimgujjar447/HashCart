'use client';

import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axiosInstance from '@/utils/axiosInstance';
import { getSocket } from '@/utils/socket';

export const useUnreadChatCount = (userId?: string | null): number => {
  const queryClient = useQueryClient();
  const queryKey = ['user-unread-chat', userId];

  const { data: unreadCount = 0 } = useQuery<number>({
    queryKey,
    queryFn: async () => {
      try {
        const res = await axiosInstance.get('/chat/unread-count');
        return Number(res.data?.unreadCount || 0);
      } catch {
        return 0;
      }
    },
    enabled: Boolean(userId),
    staleTime: 30000,
    refetchInterval: 60000,
  });

  useEffect(() => {
    if (!userId) return;

    const socket = getSocket();
    socket.emit('join_user', userId);

    const handleUnreadUpdate = (payload: { unreadCount?: number }) => {
      if (typeof payload?.unreadCount === 'number') {
        queryClient.setQueryData(queryKey, payload.unreadCount);
      }
    };

    socket.on('chat_unread_count_updated', handleUnreadUpdate);
    return () => {
      socket.off('chat_unread_count_updated', handleUnreadUpdate);
    };
  }, [userId, queryClient]);

  return userId ? unreadCount : 0;
};
