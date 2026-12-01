import { io, Socket } from 'socket.io-client';
import { getSocketUrl } from './network';

let socket: Socket | null = null;

export const getSocket = (): Socket => {
  if (!socket) {
    const socketUrl = getSocketUrl();

    socket = io(socketUrl, {
      withCredentials: true,
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      console.log('[Seller Socket] Connected to chat server:', socket?.id);
    });

    socket.on('disconnect', (reason) => {
      console.log('[Seller Socket] Disconnected from chat server:', reason);
    });

    socket.on('connect_error', (error) => {
      console.warn('[Seller Socket] Connection error:', error.message);
    });
  }

  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
