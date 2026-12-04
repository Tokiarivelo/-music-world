'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { SongPlayer } from './use-song-player';

/** The world never signals (same world picked again, a failed build): the song starts anyway after this long. */
export const REPLAY_FALLBACK_MS = 6000;

/**
 * "Play again in another world": the song goes back to 0 and waits (paused) until the new world is built and drawn,
 * then starts. Pass `onWorldLoaded` to the world view.
 */
export function useReplayWhenReady(player: Pick<SongPlayer, 'playing' | 'toggle' | 'seek' | 'restart'>): {
  replay(): void;
  onWorldLoaded(): void;
} {
  const waiting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef(player);
  live.current = player;

  const start = useCallback(() => {
    if (!waiting.current) return;
    waiting.current = false;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    live.current.restart();
  }, []);

  const replay = useCallback(() => {
    const p = live.current;
    if (p.playing) p.toggle();
    p.seek(0);
    waiting.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(start, REPLAY_FALLBACK_MS);
  }, [start]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return { replay, onWorldLoaded: start };
}
