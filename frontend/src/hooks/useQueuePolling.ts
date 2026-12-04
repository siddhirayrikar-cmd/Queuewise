import { useEffect, useRef } from 'react';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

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

    let pollId: ReturnType<typeof setInterval> | null = null;
    let eventSource: EventSource | null = null;
    let disposed = false;

    const stopAll = () => {
      if (pollId) {
        clearInterval(pollId);
        pollId = null;
      }
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    };

    const startPolling = () => {
      if (pollId || disposed) return;
      pollId = setInterval(() => {
        if (!document.hidden) {
          void savedCallback.current();
        }
      }, intervalMs);
    };

    const startStreamOrPoll = () => {
      if (disposed || document.hidden) return;

      if (officeId && typeof EventSource !== 'undefined') {
        try {
          eventSource = new EventSource(`${baseURL}/queues/${officeId}/stream`, {
            withCredentials: true,
          });
          eventSource.addEventListener('queue_update', () => {
            void savedCallback.current();
          });
          eventSource.onerror = () => {
            if (eventSource) {
              eventSource.close();
              eventSource = null;
            }
            startPolling();
          };
          return;
        } catch {
          startPolling();
          return;
        }
      }

      startPolling();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopAll();
      } else {
        void savedCallback.current();
        startStreamOrPoll();
      }
    };

    startStreamOrPoll();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopAll();
    };
  }, [intervalMs, enabled, officeId]);
}
