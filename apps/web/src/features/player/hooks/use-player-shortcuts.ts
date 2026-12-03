'use client';

import { useEffect, useRef } from 'react';
import { SEEK_STEP_SEC } from '../consts/player.consts';
import { actionForKey } from '../lib/shortcuts';
import type { SongPlayer } from './use-song-player';

const LONG_SEEK_SEC = 15;

interface QueueKeys {
  next(): void;
  previous(): void;
}

/** Global keys of the player: Space, ←/→ (Shift ±15 s), M mute, F fullscreen, Shift+N / Shift+P next and previous. */
export function usePlayerShortcuts(player: SongPlayer, enabled: boolean, queue?: QueueKeys): void {
  const muted = useRef(false);
  const { toggle, seekBy, setMuted } = player;
  const next = queue?.next;
  const previous = queue?.previous;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent): void => {
      const el = event.target instanceof HTMLElement ? event.target : null;
      const action = actionForKey(event, {
        tag: el?.tagName ?? 'BODY',
        inputType: el instanceof HTMLInputElement ? el.type : undefined,
        editable: el?.isContentEditable === true,
      });
      if (!action) return;
      if (action === 'next' && !next) return;
      if (action === 'previous' && !previous) return;
      event.preventDefault();
      switch (action) {
        case 'toggle':
          toggle();
          break;
        case 'seekBack':
          seekBy(-SEEK_STEP_SEC);
          break;
        case 'seekForward':
          seekBy(SEEK_STEP_SEC);
          break;
        case 'seekBackLong':
          seekBy(-LONG_SEEK_SEC);
          break;
        case 'seekForwardLong':
          seekBy(LONG_SEEK_SEC);
          break;
        case 'mute':
          muted.current = !muted.current;
          setMuted(muted.current);
          break;
        case 'fullscreen':
          if (document.fullscreenElement) void document.exitFullscreen();
          else void document.documentElement.requestFullscreen?.();
          break;
        case 'next':
          next?.();
          break;
        case 'previous':
          previous?.();
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, toggle, seekBy, setMuted, next, previous]);
}
