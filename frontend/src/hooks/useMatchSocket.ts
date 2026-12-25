import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { apiFetch } from '../lib/api';
import { BallEvent, ChatMessage } from '../types';

const WS_URL = import.meta.env.VITE_WS_URL || 'http://localhost:4000';

export function useMatchSocket(matchId: string) {
  const [balls, setBalls] = useState<BallEvent[]>(() => {
    try {
      const cached = localStorage.getItem(`krikbuzz_balls_${matchId}`);
      return cached ? (JSON.parse(cached) as BallEvent[]) : [];
    } catch {
      return [];
    }
  });
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [connected, setConnected] = useState(false);
  const lastSeqRef = useRef<number>(0);

  useEffect(() => {
    if (balls.length > 0) {
      lastSeqRef.current = balls[balls.length - 1].seq;
    }
  }, [balls]);

  useEffect(() => {
    let active = true;

    apiFetch<{ balls: BallEvent[] }>(`/api/matches/${matchId}/balls?since=0`)
      .then((res) => {
        if (!active) return;
        setBalls(res.balls);
        if (res.balls.length > 0) {
          lastSeqRef.current = res.balls[res.balls.length - 1].seq;
          localStorage.setItem(`krikbuzz_balls_${matchId}`, JSON.stringify(res.balls.slice(-200)));
        }
      })
      .catch(() => {});

    apiFetch<{ messages: ChatMessage[] }>(`/api/matches/${matchId}/chat`)
      .then((res) => {
        if (active) setChatMessages(res.messages);
      })
      .catch(() => {});

    const socket: Socket = io(WS_URL, {
      path: '/ws',
      query: { matchId, since: String(lastSeqRef.current) },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      if (active) setConnected(true);
    });

    socket.on('disconnect', () => {
      if (active) setConnected(false);
    });

    socket.on('ball', (incoming: BallEvent) => {
      if (!active) return;
      setBalls((prev) => {
        if (prev.some((b) => b.seq === incoming.seq)) return prev;
        const next = [...prev, incoming].sort((a, b) => a.seq - b.seq);
        lastSeqRef.current = next[next.length - 1].seq;
        localStorage.setItem(`krikbuzz_balls_${matchId}`, JSON.stringify(next.slice(-200)));
        return next;
      });
    });

    socket.on('commentary', (update: { seq: number; text: string }) => {
      if (!active) return;
      setBalls((prev) =>
        prev.map((b) => (b.seq === update.seq ? { ...b, commentary: update.text } : b))
      );
    });

    socket.on('chat', (msg: ChatMessage) => {
      if (!active) return;
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev.slice(-99), msg];
      });
    });

    return () => {
      active = false;
      socket.disconnect();
    };
  }, [matchId]);

  return { balls, chatMessages, connected };
}
