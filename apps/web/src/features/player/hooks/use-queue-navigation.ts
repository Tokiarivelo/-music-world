'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { playPath } from '@/features/playlist';
import { useQueue, type QueueItem } from '@/features/queue';

export interface QueueNavigation {
  hasNext: boolean;
  next(): void;
  /** Goes to the song played before, or restarts this one when there is none. */
  previous(): void;
  /** The song reached its end: repeat it, go to the next one, or stay. */
  onEnded(): void;
}

/**
 * Keeps the queue's current song in step with this page and moves between songs. Pages are still one per song
 * (the audio owner stays in the page), so moving means opening the other song's route.
 */
export function useQueueNavigation(current: QueueItem, restart: () => void): QueueNavigation {
  const router = useRouter();
  const setCurrent = useQueue((q) => q.setCurrent);
  const hasNext = useQueue((q) => q.upNext.length > 0 || q.repeat !== 'off');
  const { id, title, templateRef, planRef } = current;
  useEffect(() => setCurrent({ id, title, templateRef, planRef }), [setCurrent, id, title, templateRef, planRef]);

  const go = useCallback(
    (item: QueueItem | null) => {
      if (!item) return;
      if (item.id === id && item.templateRef === templateRef && item.planRef === planRef) restart();
      else router.push(playPath(item));
    },
    [router, restart, id, templateRef, planRef],
  );
  const next = useCallback(() => go(useQueue.getState().next()), [go]);
  const previous = useCallback(() => {
    const item = useQueue.getState().previous();
    if (item) go(item);
    else restart();
  }, [go, restart]);
  const onEnded = useCallback(() => {
    const { repeat, upNext } = useQueue.getState();
    if (repeat === 'one') restart();
    else if (upNext.length > 0 || repeat === 'all') next();
  }, [restart, next]);
  return { hasNext, next, previous, onEnded };
}
