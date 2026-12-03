import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMediaSession } from './use-media-session';
import type { SongPlayer } from './use-song-player';

type Handler = ((details: { seekTime?: number; seekOffset?: number }) => void) | null;

let handlers: Record<string, Handler>;
let session: { metadata: unknown; playbackState: string; setActionHandler: ReturnType<typeof vi.fn>; setPositionState: ReturnType<typeof vi.fn> };

beforeEach(() => {
  handlers = {};
  session = {
    metadata: null,
    playbackState: 'none',
    setActionHandler: vi.fn((action: string, handler: Handler) => {
      handlers[action] = handler;
    }),
    setPositionState: vi.fn(),
  };
  Object.defineProperty(navigator, 'mediaSession', { value: session, configurable: true });
  vi.stubGlobal('MediaMetadata', class { constructor(public init: unknown) {} });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'mediaSession');
});

const player = (over: Partial<SongPlayer> = {}, isPlaying = false): SongPlayer => ({
  clock: { now: () => 12, isPlaying: () => isPlaying, rate: () => 1 },
  ready: true,
  playing: isPlaying,
  duration: 60,
  run: 1,
  toggle: vi.fn(),
  restart: vi.fn(),
  seek: vi.fn(),
  seekBy: vi.fn(),
  setMuted: vi.fn(),
  ...over,
});

const INFO = { title: 'Song', artist: 'Music World' };

describe('useMediaSession', () => {
  it('publishes the metadata and the position, and clears them on unmount', () => {
    const { unmount } = renderHook(() => useMediaSession(player({}, true), INFO));
    expect((session.metadata as { init: { title: string } }).init.title).toBe('Song');
    expect(session.playbackState).toBe('playing');
    expect(session.setPositionState).toHaveBeenCalledWith({ duration: 60, position: 12, playbackRate: 1 });
    unmount();
    expect(session.metadata).toBeNull();
    expect(handlers.play).toBeNull();
  });

  it('play and pause only toggle when the state differs', () => {
    const paused = player();
    renderHook(() => useMediaSession(paused, INFO));
    handlers.pause?.({});
    expect(paused.toggle).not.toHaveBeenCalled();
    handlers.play?.({});
    expect(paused.toggle).toHaveBeenCalledTimes(1);
  });

  it('seeks from the OS and offers next only when the queue has one', () => {
    const p = player();
    const queue = { hasNext: false, next: vi.fn(), previous: vi.fn() };
    renderHook(() => useMediaSession(p, INFO, queue));
    handlers.seekto?.({ seekTime: 30 });
    handlers.seekforward?.({});
    handlers.seekbackward?.({ seekOffset: 5 });
    expect(p.seek).toHaveBeenCalledWith(30);
    expect(p.seekBy).toHaveBeenNthCalledWith(1, 10);
    expect(p.seekBy).toHaveBeenNthCalledWith(2, -5);
    expect(handlers.nexttrack).toBeNull();
    expect(handlers.previoustrack).toBe(queue.previous);
  });

  it('does nothing where the API does not exist', () => {
    Reflect.deleteProperty(navigator, 'mediaSession');
    expect(() => renderHook(() => useMediaSession(player(), INFO))).not.toThrow();
  });
});
