'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  advance,
  back,
  enqueue,
  EMPTY_QUEUE,
  playNext,
  removeFromQueue,
  setCurrent,
  setRepeat,
  setShuffle,
  type QueueItem,
  type QueueState,
  type RepeatMode,
} from '../lib/queue';

export const QUEUE_STORAGE_KEY = 'mw.queue.v1';

interface QueueActions {
  setCurrent(item: QueueItem): void;
  playNext(item: QueueItem): void;
  enqueue(item: QueueItem): void;
  remove(id: string): void;
  toggleShuffle(): void;
  cycleRepeat(): void;
  /** Moves to the next song and returns it (null at the end of the queue). */
  next(): QueueItem | null;
  /** Moves to the previous song and returns it (null: restart the current one). */
  previous(): QueueItem | null;
}

const NEXT_REPEAT: Record<RepeatMode, RepeatMode> = { off: 'all', all: 'one', one: 'off' };

const noStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };

/** Queue of the player, kept in this browser (`mw.queue.v1`). The model is pure (`lib/queue.ts`); this only holds it. */
export const useQueue = create<QueueState & QueueActions>()(
  persist(
    (set, get) => ({
      ...EMPTY_QUEUE,
      setCurrent: (item) => set((s) => setCurrent(s, item)),
      playNext: (item) => set((s) => playNext(s, item)),
      enqueue: (item) => set((s) => enqueue(s, item)),
      remove: (id) => set((s) => removeFromQueue(s, id)),
      toggleShuffle: () => set((s) => setShuffle(s, !s.shuffle)),
      cycleRepeat: () => set((s) => setRepeat(s, NEXT_REPEAT[s.repeat])),
      next: () => {
        const result = advance(get(), (n) => Math.floor(Math.random() * n));
        set(result.state);
        return result.item;
      },
      previous: () => {
        const result = back(get());
        set(result.state);
        return result.item;
      },
    }),
    {
      name: QUEUE_STORAGE_KEY,
      storage: createJSONStorage(() => (typeof window === 'undefined' ? noStorage : window.localStorage)),
      partialize: ({ current, upNext, history, shuffle, repeat }) => ({ current, upNext, history, shuffle, repeat }),
      version: 1,
    },
  ),
);
