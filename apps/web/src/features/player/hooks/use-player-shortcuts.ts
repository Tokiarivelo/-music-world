'use client';

import { useEffect, useRef } from 'react';
import { SEEK_STEP_SEC } from '../consts/player.consts';
import { actionForKey, targetInfo } from '../lib/shortcuts';
import type { SongPlayer } from './use-song-player';

const LONG_SEEK_SEC = 15;
const VOLUME_STEP = 0.1;

interface QueueKeys {
  next(): void;
  previous(): void;
}

/** Global keys of the player: Space, ←/→ (Shift ±15 s), ↑/↓ volume, M mute, F fullscreen, Shift+N / Shift+P next and previous. */
export function usePlayerShortcuts(player: SongPlayer, enabled: boolean, queue?: QueueKeys): void {
  const muted = useRef(false);
  const { toggle, seekBy, setMuted, setVolume } = player;
  const volume = useRef(player.volume ?? 1);
  useEffect(() => {
    volume.current = player.volume ?? 1;
  }, [player.volume]);
  const next = queue?.next;
  const previous = queue?.previous;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent): void => {
      const action = actionForKey(event, targetInfo(event.target));
      if (!action) return;
      if (action === 'next' && !next) return;
      if (action === 'previous' && !previous) return;
      if (action === 'lyrics' || action === 'queue' || action === 'help') return;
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
        case 'volumeUp':
        case 'volumeDown':
          if (!setVolume) break;
          volume.current = Math.min(1, Math.max(0, volume.current + (action === 'volumeUp' ? VOLUME_STEP : -VOLUME_STEP)));
          setVolume(volume.current);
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
        default:
          break; // the panel keys belong to the dock
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, toggle, seekBy, setMuted, setVolume, next, previous]);
}
