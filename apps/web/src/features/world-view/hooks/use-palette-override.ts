import { useEffect, useRef, useSyncExternalStore } from "react";
import type { WorldHandle, WorldScene } from "@/xr/world-host";
import { effectiveLightLevel, effectiveOverride, getPaletteStore, type PaletteStore } from "../lib/palette-store";

/** A colour change rebuilds the views of the world: during a slider drag at most one rebuild per this many ms. */
export const PALETTE_REBUILD_INTERVAL_MS = 150;
const NOOP = () => () => undefined;
const SERVER_STATE = { seed: null, override: null, locked: [], brightness: 0, contrast: 0 } as const;

/** The shared color store of the scene's template (null before there is a scene). */
export function usePaletteStore(scene: WorldScene | undefined): PaletteStore | null {
  const template = scene?.template;
  return template ? getPaletteStore(template.id, template.palette) : null;
}

/**
 * Keeps the world colored with the listener's choice (I4): a change reaches the world as a view override, applied
 * after `load` so a new song or template never loses it.
 */
export function usePaletteOverride(handle: WorldHandle | null, scene: WorldScene | undefined): void {
  const store = usePaletteStore(scene);
  const state = useSyncExternalStore(
    store ? store.subscribe : NOOP,
    store ? store.getState : () => SERVER_STATE,
    () => SERVER_STATE,
  );
  // The first change goes through at once; the ones that follow during the next interval are merged into one, the last.
  const gate = useRef<{ until: number; timer: ReturnType<typeof setTimeout> | null }>({ until: 0, timer: null });
  useEffect(() => {
    if (!handle || !scene) return;
    const apply = (): void => {
      gate.current.until = Date.now() + PALETTE_REBUILD_INTERVAL_MS;
      gate.current.timer = null;
      handle.setPaletteOverride(effectiveOverride(scene.template.palette, state));
    };
    const pending = gate.current;
    if (pending.timer) clearTimeout(pending.timer);
    const wait = pending.until - Date.now();
    if (wait <= 0) apply();
    else pending.timer = setTimeout(apply, wait);
    return () => {
      if (pending.timer) clearTimeout(pending.timer);
      pending.timer = null;
    };
  }, [handle, scene, state]);
  const lightLevel = effectiveLightLevel(state);
  useEffect(() => {
    handle?.setLightLevel(lightLevel);
  }, [handle, lightLevel]);
}
