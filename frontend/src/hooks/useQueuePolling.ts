import { useEffect, useRef } from 'react';
import { getSocket } from '../services/socket';

export function useQueuePolling(
  callback: () => void | Promise<void>,
  intervalMs = 15000,
  enabled = true,
  officeId?: string
) {
  const savedCallback = useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return;

    const socket = getSocket();
    let pollId: ReturnType<typeof setInterval> | null = null;

    const startFallbackPoll = () => {
      if (pollId) return;
      pollId = setInterval(() => {
        if (!document.hidden && !socket.connected) {
          void savedCallback.current();
        }
      }, intervalMs);
    };

    const stopFallbackPoll = () => {
      if (pollId) {
        clearInterval(pollId);
        pollId = null;
      }
    };

    const joinRoomIfNeeded = () => {
      if (officeId) {
        socket.emit('joinBranch', officeId);
      }
    };

    const handleConnect = () => {
      stopFallbackPoll();
      joinRoomIfNeeded();
      void savedCallback.current();
    };

    const handleDisconnect = () => {
      startFallbackPoll();
    };

    const handleQueueUpdated = () => {
      if (!document.hidden) {
        void savedCallback.current();
      }
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        void savedCallback.current();
        if (!socket.connected) {
          socket.connect();
        }
      }
    };

    if (socket.connected) {
      joinRoomIfNeeded();
    } else {
      startFallbackPoll();
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on(officeId ? 'queueUpdated' : 'directoryUpdated', handleQueueUpdated);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (officeId) {
        socket.emit('leaveBranch', officeId);
      }
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off(officeId ? 'queueUpdated' : 'directoryUpdated', handleQueueUpdated);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopFallbackPoll();
    };
  }, [intervalMs, enabled, officeId]);
}
