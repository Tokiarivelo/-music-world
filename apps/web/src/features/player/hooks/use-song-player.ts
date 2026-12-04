'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioBufferLike, AudioClock, AudioContextLike } from '../interfaces/audio.interfaces';
import { layerStore } from '@/xr/layer-store';
import { AudioPlayer, STEM_NAMES, type StemBuffers, type StemName } from '../lib/audio-player';

/** A Play pressed this close to the start (or at the end) begins a new run of the song. */
const NEW_RUN_WITHIN_SEC = 0.5;
/** Clock used before the song is decoded: the world shows t = 0. */
const IDLE_CLOCK: AudioClock = { now: () => 0, isPlaying: () => false, rate: () => 1 };

export interface SongPlayer {
  /** Stable clock object for the world: always reads the current player, across song changes. */
  clock: AudioClock;
  ready: boolean;
  playing: boolean;
  duration: number;
  /** Number of times the song was started from its beginning (first Play, or Play after the end): 0 before. Reset per song. */
  run: number;
  toggle(): void;
  /** Starts the song again from 0 as a new run (a new play seed), whether it was playing, paused or finished. */
  restart(): void;
  seek(sec: number): void;
  seekBy(deltaSec: number): void;
  /** Mutes the song, keeping its clock ("Play my edits"). */
  setMuted(muted: boolean): void;
  /** Master volume in [0, 1]; kept across songs. */
  volume?: number;
  setVolume?(volume: number): void;
}

export type PlayerContext = AudioContextLike & { resume(): Promise<unknown>; close(): Promise<unknown> };

export interface SongPlayerDeps {
  createContext(): PlayerContext;
  loadBuffer(): Promise<AudioBufferLike>;
  /** The separated stems of the song (drums, bass, vocals, other), when it has them; loaded the first time a part is switched off. */
  loadStems?(): Promise<StemBuffers>;
  /**
   * Identity of the song. When it changes, the old song stops and the new one is loaded in the same audio context
   * (the clock object stays the same). `null`: no song yet. Omitted: the song is loaded once.
   */
  sourceKey?: string | null;
}

/** Owns one AudioContext and the AudioPlayer of the current song; `clock.now()` is the world's only time source. */
export function useSongPlayer(deps: SongPlayerDeps): SongPlayer {
  const playerRef = useRef<AudioPlayer | null>(null);
  const ctxRef = useRef<PlayerContext | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [run, setRun] = useState(0);
  const [volume, setVolumeState] = useState(1);
  const volumeRef = useRef(1);
  const mutedRef = useRef(false);
  const depsRef = useRef(deps);
  useEffect(() => {
    depsRef.current = deps;
  });
  const sourceKey = deps.sourceKey;

  // The stems of the current song, loaded once and kept: switching a part off and on again never fetches it twice.
  const stemsRef = useRef<Promise<StemBuffers> | null>(null);

  const [clock] = useState<AudioClock>(() => ({
    now: () => (playerRef.current ?? IDLE_CLOCK).now(),
    isPlaying: () => (playerRef.current ?? IDLE_CLOCK).isPlaying(),
    rate: () => (playerRef.current ?? IDLE_CLOCK).rate(),
  }));

  // One audio context for the life of the hook.
  useEffect(() => {
    const ctx = depsRef.current.createContext();
    ctxRef.current = ctx;
    return () => {
      playerRef.current?.stop();
      playerRef.current = null;
      ctxRef.current = null;
      void ctx.close().catch(() => undefined);
    };
  }, []);

  // The layers panel (drums, bass, voice, other) also decides what is heard: a part that is hidden is not played.
  const syncStems = useCallback((player: AudioPlayer): void => {
    const silenced = new Set<StemName>(STEM_NAMES.filter((name) => layerStore.hidden.has(name)));
    player.setSilencedStems(silenced);
    const load = depsRef.current.loadStems;
    if (silenced.size === 0 || !load) return;
    stemsRef.current ??= load().catch((error: unknown) => {
      console.error('[player] could not load the stems', error);
      return {};
    });
    void stemsRef.current.then((stems) => {
      if (playerRef.current === player) player.setStems(stems);
    });
  }, []);
  useEffect(
    () =>
      layerStore.subscribe(() => {
        if (playerRef.current) syncStems(playerRef.current);
      }),
    [syncStems],
  );

  // One song at a time: a new `sourceKey` stops the old one and loads the next.
  useEffect(() => {
    let cancelled = false;
    const ctx = ctxRef.current;
    if (!ctx || sourceKey === null) return;
    depsRef.current
      .loadBuffer()
      .then((buffer) => {
        if (cancelled) return;
        const player = new AudioPlayer(ctx, buffer);
        player.setVolume(volumeRef.current);
        player.setMuted(mutedRef.current);
        playerRef.current = player;
        stemsRef.current = null;
        syncStems(player);
        setDuration(buffer.duration);
        setReady(true);
      })
      .catch((error: unknown) => console.error('[player] could not prepare the song', error));
    return () => {
      cancelled = true;
      playerRef.current?.stop();
      playerRef.current = null;
      stemsRef.current = null;
      setReady(false);
      setPlaying(false);
      setDuration(0);
      setRun(0);
    };
  }, [sourceKey, syncStems]);

  const toggle = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    if (player.isPlaying()) {
      player.pause();
      setPlaying(false);
    } else {
      void ctxRef.current?.resume(); // autoplay policy: resume inside the user gesture
      const at = player.now();
      if (at < NEW_RUN_WITHIN_SEC || at >= player.duration()) setRun((r) => r + 1);
      player.play();
      setPlaying(true);
    }
  }, []);

  const restart = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    void ctxRef.current?.resume();
    player.seek(0);
    setRun((r) => r + 1);
    player.play();
    setPlaying(true);
  }, []);

  const seek = useCallback((sec: number) => playerRef.current?.seek(sec), []);
  const seekBy = useCallback((delta: number) => {
    const player = playerRef.current;
    if (player) player.seek(player.now() + delta);
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    mutedRef.current = muted;
    playerRef.current?.setMuted(muted);
  }, []);

  const setVolume = useCallback((next: number) => {
    const level = Math.min(1, Math.max(0, Number.isFinite(next) ? next : 1));
    volumeRef.current = level;
    playerRef.current?.setVolume(level);
    setVolumeState(level);
  }, []);

  return { clock, ready, playing, duration, run, toggle, restart, seek, seekBy, setMuted, volume, setVolume };
}
