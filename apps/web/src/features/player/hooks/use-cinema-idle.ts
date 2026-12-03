'use client';

import { useEffect, useState } from 'react';

/** Milliseconds without pointer, touch or key before the controls fade (cinema mode). */
export const CINEMA_IDLE_MS = 3000;
/** How often the idle time is checked. */
const CHECK_MS = 250;
const EVENTS = ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel'] as const;

/**
 * True once the user has not moved for `idleMs` while `active` (the song plays and no panel is open).
 * A UI timer only: it never schedules anything of the world, which follows the audio clock.
 */
export function useCinemaIdle(active: boolean, idleMs = CINEMA_IDLE_MS): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!active) return;
    let last = Date.now();
    const wake = (): void => {
      last = Date.now();
      setIdle(false);
    };
    // Capture phase: the 3D canvas stops some pointer events from bubbling.
    for (const name of EVENTS) window.addEventListener(name, wake, { capture: true, passive: true });
    const check = setInterval(() => setIdle(Date.now() - last >= idleMs), CHECK_MS);
    return () => {
      clearInterval(check);
      for (const name of EVENTS) window.removeEventListener(name, wake, { capture: true });
      setIdle(false);
    };
  }, [active, idleMs]);
  return active && idle;
}
