'use client';

import { useEffect, useRef } from 'react';
import type { SongPlayer } from './use-song-player';

/** Seconds before the end that count as "reached the end" (the clock is clamped to the duration). */
const END_EPSILON_SEC = 0.05;

/** Calls `onEnded` once per run when the song reaches its end (never before the first Play). */
export function useEndOfRun(player: Pick<SongPlayer, 'run' | 'duration'>, time: number, onEnded: (() => void) | undefined): void {
  const endedRun = useRef(0);
  const { run, duration } = player;
  useEffect(() => {
    if (!onEnded || run === 0 || duration <= 0 || endedRun.current === run) return;
    if (time >= duration - END_EPSILON_SEC) {
      endedRun.current = run;
      onEnded();
    }
  }, [time, run, duration, onEnded]);
}
