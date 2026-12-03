'use client';

import { useEffect } from 'react';
import type { SongPlayer } from './use-song-player';

export interface MediaSessionInfo {
  title: string;
  artist: string;
  /** Same-origin image shown on the lock screen and in the OS media controls. */
  artwork?: { src: string; sizes: string; type: string };
}

interface QueueKeys {
  hasNext: boolean;
  next(): void;
  previous(): void;
}

const SEEK_OFFSET_SEC = 10;

/**
 * Title, artwork and OS / headphone buttons (play, pause, seek, previous, next) through the Media Session API.
 * The song is Web Audio, not an `<audio>` element: browsers show the session while the page makes sound.
 */
export function useMediaSession(player: SongPlayer, info: MediaSessionInfo, queue?: QueueKeys): void {
  const { toggle, seek, seekBy, clock, duration, playing, run } = player;
  const { title, artist, artwork } = info;
  const next = queue?.hasNext ? queue.next : undefined;
  const previous = queue?.previous;

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    const session = navigator.mediaSession;
    session.metadata = new MediaMetadata({ title, artist, artwork: artwork ? [artwork] : [] });
    return () => {
      session.metadata = null;
    };
  }, [title, artist, artwork]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null): void => {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // An action this browser does not know: the others still work.
      }
    };
    set('play', () => {
      if (!clock.isPlaying()) toggle();
    });
    set('pause', () => {
      if (clock.isPlaying()) toggle();
    });
    set('seekto', (details) => {
      if (typeof details.seekTime === 'number') seek(details.seekTime);
    });
    set('seekbackward', (details) => seekBy(-(details.seekOffset ?? SEEK_OFFSET_SEC)));
    set('seekforward', (details) => seekBy(details.seekOffset ?? SEEK_OFFSET_SEC));
    set('previoustrack', previous ?? null);
    set('nexttrack', next ?? null);
    return () => {
      for (const action of ['play', 'pause', 'seekto', 'seekbackward', 'seekforward', 'previoustrack', 'nexttrack'] as const) set(action, null);
    };
  }, [clock, toggle, seek, seekBy, next, previous]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    session.playbackState = playing ? 'playing' : 'paused';
    if (duration > 0) {
      try {
        session.setPositionState({ duration, position: Math.min(duration, clock.now()), playbackRate: clock.rate() || 1 });
      } catch {
        // Some browsers refuse a position outside the duration; the next change sets it again.
      }
    }
  }, [playing, run, duration, clock]);
}
