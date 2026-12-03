import type { MODELS } from './shapes/model-catalog';

/**
 * Warm-up done while the user is still on a library page, so "play" does not start from a black canvas: the JS of the
 * world (three, IWSDK, systems, the canvas chunk) and the authored GLB files are fetched ahead, in idle time.
 * Nothing here creates a World, touches WebGL or starts a clock: it only fills module and HTTP caches.
 */

interface Hints {
  readonly connection?: { readonly saveData?: boolean };
}

/** False when the user asked to save data: nothing is fetched ahead then. */
export function canPreload(hints: Hints = typeof navigator === 'undefined' ? {} : (navigator as Hints)): boolean {
  return hints.connection?.saveData !== true;
}

/** Every distinct GLB file name of the model catalog. */
export function modelFiles(models: typeof MODELS): string[] {
  return [...new Set(Object.values(models).map((spec) => spec.file))];
}

/** Runs `task` when the browser is idle (a short timeout where `requestIdleCallback` does not exist). */
function whenIdle(task: () => void): void {
  const w = globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(task, { timeout: 4000 });
  else setTimeout(task, 1500);
}

let runtimeStarted = false;

/** Fetches the 3D runtime chunks (the same dynamic imports `world-host` makes), once. */
export function preloadRuntime(): void {
  if (runtimeStarted || !canPreload()) return;
  runtimeStarted = true;
  whenIdle(() => {
    void import('three');
    void import('@iwsdk/core');
    void import('./systems/world-systems');
    void import('./systems/xr-systems');
    void import('./systems/xr-panel-system');
    void import('./systems/navigation-system');
    void import('@/features/world-view/components/WorldCanvas');
  });
}

let modelsStarted = false;

/**
 * Fetches the GLB files one by one (the browser HTTP cache then serves them when the world builds), each in its own idle
 * slice so a small machine is never blocked. Files are not parsed here.
 */
export function preloadModels(files?: readonly string[], base = '/models'): void {
  if (modelsStarted || !canPreload()) return;
  modelsStarted = true;
  const queue: string[] = files ? [...files] : [];
  const next = (): void => {
    const file = queue.shift();
    if (!file) return;
    fetch(`${base}/${file}.glb`, { priority: 'low' } as RequestInit)
      .then((r) => r.arrayBuffer())
      .catch(() => undefined)
      .finally(() => whenIdle(next));
  };
  // The catalog imports three.js: read it in idle time too, so the first load of a library page stays light.
  if (files) whenIdle(next);
  else
    whenIdle(() => {
      void import('./shapes/model-catalog').then(({ MODELS: catalog }) => {
        queue.push(...modelFiles(catalog));
        next();
      });
    });
}
