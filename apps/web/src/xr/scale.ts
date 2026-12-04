/**
 * World scale (I7): how big the plate is around the viewer. View state only: `worldStateAt` and the layout keep their
 * normalized units; the scene root is scaled and the environment follows, so the same plan can be a table-top diorama
 * or a world the viewer stands in (eye at 1.6 m on the plate, buildings several times taller).
 */
import {
  CAMERA_FAR_M,
  DIORAMA_POSITION,
  DIORAMA_WIDTH_M,
  ENV_FOG_FAR_M,
  ENV_FOG_NEAR_M,
  IMMERSIVE_CAMERA_FAR_M,
  IMMERSIVE_CAMERA_NEAR_M,
  CAMERA_NEAR_M,
  IMMERSIVE_ENV_SCALE,
  IMMERSIVE_OBJECT_SCALE,
  IMMERSIVE_PLATE_M,
  IMMERSIVE_START_Z_M,
  NAV_TARGET_RADIUS_M,
} from './constants';
import type { Vec3 } from './navigation/orbit-camera';

export type ScaleMode = 'diorama' | 'immersive';

export interface Placement {
  x: number;
  y: number;
  z: number;
}

/** Width of the plate in metres. */
export function plateWidthM(mode: ScaleMode): number {
  return mode === 'immersive' ? IMMERSIVE_PLATE_M : DIORAMA_WIDTH_M;
}

/** Scale of the scene root: plate metres (template units) to world metres. */
export function rootScale(mode: ScaleMode, terrainSize: number): number {
  // The big world keeps the object size; the table-top diorama frames the middle of the world and lets the rest run out past the frame.
  const wide = mode === 'immersive' ? 1 : framedPlates();
  return plateWidthM(mode) / ((terrainSize > 0 ? terrainSize : 1) * wide);
}

/** Plates of the world the table-top diorama fits in its frame; a wider world (a town) runs on beyond it, toward the horizon. */
export const DIORAMA_FRAME_SPAN = 4;
/** A world of at most this many plates is framed closer, so the camera enters the circle of the built land and no empty rim is shown. */
export const DIORAMA_TIGHT_SPAN = 4;
/** Share of a compact world inside the frame: the world is about 1.6 times wider than the frame, so the camera stands inside the circle. */
export const DIORAMA_TIGHT_RATIO = 0.62;

/** Plates of the world inside the table-top frame (the world runs on past it). */
function framedPlates(): number {
  // Only a compact city (more than a reef's 2 plates, at most `DIORAMA_TIGHT_SPAN`) is framed closer; a plate or a reef keeps its frame.
  return span > 2 && span <= DIORAMA_TIGHT_SPAN ? span * DIORAMA_TIGHT_RATIO : Math.min(span, DIORAMA_FRAME_SPAN);
}

/** How many plates wide the world is (a city is wider than its plate); set when a scene is loaded. */
let span = 1;
export function setWorldSpan(value: number): void {
  span = value >= 1 ? value : 1;
}

/** Target radius for the diorama navigation clamp; scaled for wider worlds so the whole diorama can be explored. */
export function targetRadiusM(): number {
  if (span <= 1) return NAV_TARGET_RADIUS_M;
  const wide = framedPlates();
  return NAV_TARGET_RADIUS_M * Math.max(1, (span / wide) * 1.5);
}

/** Width of the area the viewer can walk, in metres. */
export function worldWidthM(mode: ScaleMode): number {
  return plateWidthM(mode) * span;
}

/** Size factor of instances: in the wide immersive plate objects keep their calibrated size (see `IMMERSIVE_OBJECT_SCALE`). */
export function objectScale(mode: ScaleMode): number {
  return mode === 'immersive' ? IMMERSIVE_OBJECT_SCALE : 1;
}

/** Where the plate centre sits. Immersive: the plate top is the floor and the viewer starts inside its near edge. */
export function anchorPlacement(mode: ScaleMode): Placement {
  return mode === 'immersive' ? { x: 0, y: 0, z: -IMMERSIVE_START_Z_M } : { ...DIORAMA_POSITION };
}

/** Scale of the environment (ground, hills): the horizon has to stay beyond the plate. */
export function environmentScale(mode: ScaleMode): number {
  return mode === 'immersive' ? IMMERSIVE_ENV_SCALE : 1;
}

export function fogRange(mode: ScaleMode): { near: number; far: number } {
  const k = environmentScale(mode);
  // The wide world is walked: the town spans 200 m, so the haze must not eat the houses and trees that are still in it.
  const reach = mode === 'immersive' ? 1.5 : 1;
  return { near: ENV_FOG_NEAR_M * k * reach, far: ENV_FOG_FAR_M * k * reach };
}

export function cameraNear(mode: ScaleMode): number {
  return mode === 'immersive' ? IMMERSIVE_CAMERA_NEAR_M : CAMERA_NEAR_M;
}

export function cameraFar(mode: ScaleMode): number {
  return mode === 'immersive' ? IMMERSIVE_CAMERA_FAR_M : CAMERA_FAR_M;
}

/**
 * The orbit camera (explore and cinematic views) is tuned in diorama metres. In the immersive scale (dome world) the
 * same pose is mapped to the big world: relative to the plate centre, multiplied by the plate width ratio.
 */
export const VIEW_SCALE = IMMERSIVE_PLATE_M / DIORAMA_WIDTH_M;

/** Metres of the world per metre of the orbit pose (the factor `viewToWorld` applies to distances). */
export function viewDistanceScale(mode: ScaleMode): number {
  return mode === 'immersive' ? VIEW_SCALE * framedPlates() : 1;
}

export function viewToWorld(p: Vec3, mode: ScaleMode, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  if (mode !== 'immersive') {
    out.x = p.x;
    out.y = p.y;
    out.z = p.z;
    return out;
  }
  const at = anchorPlacement('immersive');
  const wide = framedPlates();
  const k = VIEW_SCALE * wide;
  out.x = at.x + (p.x - DIORAMA_POSITION.x) * k;
  out.y = at.y + (p.y - DIORAMA_POSITION.y) * k;
  out.z = at.z + (p.z - DIORAMA_POSITION.z) * k;
  return out;
}

export function worldToView(p: Vec3, mode: ScaleMode, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  if (mode !== 'immersive') {
    out.x = p.x;
    out.y = p.y;
    out.z = p.z;
    return out;
  }
  const at = anchorPlacement('immersive');
  const wide = framedPlates();
  const k = VIEW_SCALE * wide;
  out.x = DIORAMA_POSITION.x + (p.x - at.x) / k;
  out.y = DIORAMA_POSITION.y + (p.y - at.y) / k;
  out.z = DIORAMA_POSITION.z + (p.z - at.z) / k;
  return out;
}

type Listener = (mode: ScaleMode) => void;

/** Shared scale mode of one page (one music world per page): views subscribe instead of being rebuilt. */
class ScaleStore {
  private current: ScaleMode = 'diorama';
  private readonly listeners = new Set<Listener>();
  private boost = 1;
  private readonly boostListeners = new Set<(boost: number) => void>();

  get mode(): ScaleMode {
    return this.current;
  }

  /** Fog distance multiplier (>= 1): the explore camera floats far above the plate, the fog must not swallow it. */
  get fogBoost(): number {
    return this.boost;
  }

  setFogBoost(boost: number): void {
    const next = Math.max(1, Math.round(boost * 20) / 20);
    if (next === this.boost) return;
    this.boost = next;
    for (const listener of this.boostListeners) listener(next);
  }

  onFogBoost(listener: (boost: number) => void): () => void {
    this.boostListeners.add(listener);
    return () => {
      this.boostListeners.delete(listener);
    };
  }

  set(mode: ScaleMode): void {
    if (mode === this.current) return;
    this.current = mode;
    for (const listener of this.listeners) listener(mode);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const scaleStore = new ScaleStore();
