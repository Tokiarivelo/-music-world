'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { QueueItem } from '@/features/queue';
import type { AudioBufferLike } from '../interfaces/audio.interfaces';
import type { StemBuffers } from '../lib/audio-player';
import { useSongPlayer, type PlayerContext as PlayerAudioContext, type SongPlayer } from '../hooks/use-song-player';

const defaultContext = (): PlayerAudioContext => new AudioContext();

/** The song a play page asks for: its queue identity and how to load its audio. */
export interface PlayerSource extends QueueItem {
  loadBuffer(): Promise<AudioBufferLike>;
  /** Separated stems of the song, when it has them (uploaded projects). */
  loadStems?(): Promise<StemBuffers>;
}

interface PlayerContextValue {
  player: SongPlayer;
  /** The song loaded in the shared player, or null. */
  source: QueueItem | null;
  setSource(source: PlayerSource): void;
  /** Pauses the shared song (a page with its own preview player, such as the template editor). */
  pause(): void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

const NO_SOURCE = (): Promise<AudioBufferLike> => Promise.reject(new Error('no song'));

/**
 * Owns the one audio context of the site and the song playing, above the routes (root layout): the music keeps
 * playing while the user browses. The play pages register their song with `usePlayerSource`.
 */
export function PlayerProvider({ children, createContext: create = defaultContext }: { children: ReactNode; createContext?: () => PlayerAudioContext }) {
  const [source, setSourceState] = useState<QueueItem | null>(null);
  const loadRef = useRef<() => Promise<AudioBufferLike>>(NO_SOURCE);
  const stemsRef = useRef<(() => Promise<StemBuffers>) | undefined>(undefined);
  const player = useSongPlayer({
    createContext: create,
    loadBuffer: () => loadRef.current(),
    loadStems: () => (stemsRef.current ? stemsRef.current() : Promise.resolve({})),
    sourceKey: source?.id ?? null,
  });

  const setSource = useCallback((next: PlayerSource) => {
    const { loadBuffer, loadStems, ...item } = next;
    setSourceState((prev) => {
      if (!prev || prev.id !== item.id) {
        loadRef.current = loadBuffer;
        stemsRef.current = loadStems;
      }
      return prev && prev.id === item.id && prev.title === item.title && prev.templateRef === item.templateRef && prev.planRef === item.planRef ? prev : item;
    });
  }, []);

  const { clock, toggle } = player;
  const pause = useCallback(() => {
    if (clock.isPlaying()) toggle();
  }, [clock, toggle]);

  const value = useMemo(() => ({ player, source, setSource, pause }), [player, source, setSource, pause]);
  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

function usePlayerContext(): PlayerContextValue {
  const value = useContext(PlayerContext);
  if (!value) throw new Error('PlayerProvider is missing above this component');
  return value;
}

/** The shared player and its song, for the transport outside the play pages (mini player). */
export function useSharedPlayer(): { player: SongPlayer; source: QueueItem | null } {
  const { player, source } = usePlayerContext();
  return { player, source };
}

/** Pauses the shared song while this component is shown (pages with their own preview player). */
export function usePauseSharedPlayer(): void {
  const value = useContext(PlayerContext);
  const pause = value?.pause;
  useEffect(() => pause?.(), [pause]);
}

const noop = (): void => undefined;

/**
 * A play page's song in the shared player. Until the shared player holds this song, the page sees a player that
 * is not ready (so a play of the previous song is never recorded for this one). Leaving the page keeps the music on.
 */
export function usePlayerSource(source: PlayerSource): SongPlayer {
  const { player, source: current, setSource } = usePlayerContext();
  const { id, title, templateRef, planRef, loadBuffer, loadStems } = source;
  useEffect(() => setSource({ id, title, templateRef, planRef, loadBuffer, loadStems }), [setSource, id, title, templateRef, planRef, loadBuffer, loadStems]);
  // "Play my edits" mutes the song; it must not stay muted once the page is left.
  const { setMuted } = player;
  useEffect(() => () => setMuted(false), [setMuted]);
  const active = current?.id === id;
  return useMemo<SongPlayer>(
    () =>
      active
        ? player
        : { ...player, ready: false, playing: false, duration: 0, run: 0, toggle: noop, restart: noop, seek: noop, seekBy: noop },
    [active, player],
  );
}
