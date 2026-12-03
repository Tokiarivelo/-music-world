import { isLowEndDevice } from './perf-tier';
import { createMusicWorld, type WorldHandle } from './world-host';

/**
 * Keeps the last world for a short while after its page is left, so resuming a song does not rebuild the IWSDK world
 * (World.create, shader programs, renderer). The cost is memory and GPU buffers, so it is bounded:
 * one world at most, destroyed after `KEEP_ALIVE_MS`, and never kept on a small machine (`isLowEndDevice`).
 */
export const KEEP_ALIVE_MS = 60_000;

interface Parked {
  readonly handle: WorldHandle;
  readonly timer: ReturnType<typeof setTimeout>;
}

let parked: Parked | null = null;

function discardParked(): void {
  if (!parked) return;
  clearTimeout(parked.timer);
  parked.handle.dispose();
  parked = null;
}

/** The kept world put into `container`, or a new one. */
export function acquireWorld(
  container: HTMLDivElement,
  create: (container: HTMLDivElement) => Promise<WorldHandle> = createMusicWorld,
): Promise<WorldHandle> {
  if (parked) {
    const { handle, timer } = parked;
    clearTimeout(timer);
    parked = null;
    handle.attach(container);
    return Promise.resolve(handle);
  }
  return create(container);
}

/** Leaves a world: kept (parked) for `keepMs`, or destroyed at once on a small machine or when `keepMs` is 0. */
export function releaseWorld(
  handle: WorldHandle,
  keepMs = KEEP_ALIVE_MS,
  lowEnd = isLowEndDevice(),
): void {
  if (lowEnd || keepMs <= 0) {
    handle.dispose();
    return;
  }
  discardParked();
  handle.park();
  parked = { handle, timer: setTimeout(discardParked, keepMs) };
}

/** Destroys the kept world now (sign-out, tests). */
export function discardKeptWorld(): void {
  discardParked();
}
