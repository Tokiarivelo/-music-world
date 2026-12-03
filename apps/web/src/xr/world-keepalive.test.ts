import { afterEach, describe, expect, it, vi } from 'vitest';
import { acquireWorld, discardKeptWorld, KEEP_ALIVE_MS, releaseWorld } from './world-keepalive';
import type { WorldHandle } from './world-host';

vi.mock('./world-host', () => ({ createMusicWorld: vi.fn() }));

function fake(): WorldHandle {
  return { park: vi.fn(), attach: vi.fn(), dispose: vi.fn() } as unknown as WorldHandle;
}
const box = (): HTMLDivElement => document.createElement('div');

afterEach(() => {
  discardKeptWorld();
  vi.useRealTimers();
});

describe('world keep-alive', () => {
  it('destroys at once on a small machine', () => {
    const w = fake();
    releaseWorld(w, KEEP_ALIVE_MS, true);
    expect(w.dispose).toHaveBeenCalledTimes(1);
    expect(w.park).not.toHaveBeenCalled();
  });

  it('parks the world and hands it back to the next page without creating another', async () => {
    const w = fake();
    const create = vi.fn();
    releaseWorld(w, KEEP_ALIVE_MS, false);
    expect(w.park).toHaveBeenCalledTimes(1);
    const el = box();
    await expect(acquireWorld(el, create)).resolves.toBe(w);
    expect(w.attach).toHaveBeenCalledWith(el);
    expect(create).not.toHaveBeenCalled();
    expect(w.dispose).not.toHaveBeenCalled();
  });

  it('creates a world when none is kept', async () => {
    const w = fake();
    const create = vi.fn(async () => w);
    await expect(acquireWorld(box(), create)).resolves.toBe(w);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('destroys the kept world after the delay', () => {
    vi.useFakeTimers();
    const w = fake();
    releaseWorld(w, 1000, false);
    vi.advanceTimersByTime(999);
    expect(w.dispose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(w.dispose).toHaveBeenCalledTimes(1);
  });

  it('keeps one world at most: a second release destroys the first', () => {
    const a = fake();
    const b = fake();
    releaseWorld(a, KEEP_ALIVE_MS, false);
    releaseWorld(b, KEEP_ALIVE_MS, false);
    expect(a.dispose).toHaveBeenCalledTimes(1);
    expect(b.dispose).not.toHaveBeenCalled();
  });
});
