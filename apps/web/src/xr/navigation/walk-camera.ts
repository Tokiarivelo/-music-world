/**
 * First-person walk on the plate (I7 requirement 3). Pure and framework-free: positions are in world metres on the
 * ground plane, yaw 0 looks toward −z (like the orbit camera), the eye is at `EYE_HEIGHT_M`. The plate is scaled by
 * `rootScale` and centred on `anchor`; the walker may go `WALK_MARGIN_M` past its edge, where the environment ground
 * continues, so the world is not a closed square.
 */
import {
  BUILDING_VARIANT_FOOTPRINT,
  CITY_FOOTPRINT,
  COMPANION_SPREAD_SEC,
  cityOf,
  isCityKind,
  templateHasCity,
  townPool,
  townFootprint,
} from "@/engine/city";
import { MODELS } from "../shapes/model-catalog";
import { crowdItemsOf, crowdPosesAt, type CrowdItem } from "@/engine/crowd";
import type { SpawnPlan } from "@/engine/spawn-plan";
import {
  EYE_HEIGHT_M,
  IMMERSIVE_OBJECT_SCALE,
  KIND_FOOTPRINT,
  NAV_MAX_STEP_SEC,
  RECIPE_FOOTPRINT,
  WALK_FAST_FACTOR,
  WALK_KEY_LOOK_RAD_PER_SEC,
  WALK_LOOK_RAD_PER_PX,
  WALK_MARGIN_M,
  WALK_PITCH_LIMIT_RAD,
  WALK_SPEED_MPS,
} from "../constants";
import type { FlyKeys } from "./orbit-camera";

export interface WalkPose {
  readonly x: number;
  readonly z: number;
  /** Radians; 0 looks toward −z, positive turns toward −x (same sign as the orbit camera). */
  readonly yaw: number;
  /** Radians above the horizon, within ±`WALK_PITCH_LIMIT_RAD`. */
  readonly pitch: number;
}

export interface Circle {
  x: number;
  z: number;
  r: number;
}

export interface WalkBounds {
  /** Plate centre and half width in world metres. */
  cx: number;
  cz: number;
  half: number;
  /** Dome world: the walker stays inside a circle (`DOME_WALK_RATIO` of the half width) and starts at the centre. */
  dome?: boolean;
  /** Metres south of the plate centre where the walk starts (default 30, 0 in a dome): a plan with a keep starts beside it, not on it. */
  startDz?: number;
}

/** Share of the half width the walker may reach inside the dome. */
export const DOME_WALK_RATIO = 0.85;

/** Radius of the walker's body (m). */
export const WALKER_RADIUS_M = 0.4;

export function startPose(
  bounds: WalkBounds,
  startZ = bounds.cz + (bounds.startDz ?? (bounds.dome ? 0 : 30)),
): WalkPose {
  return { x: bounds.cx, z: startZ, yaw: 0, pitch: 0 };
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Keeps the walker on the plate plus the margin. Non-finite values fall back to the plate centre. */
export function clampToBounds(
  x: number,
  z: number,
  b: WalkBounds,
): { x: number; z: number } {
  if (b.dome) {
    const px = Number.isFinite(x) ? x - b.cx : 0;
    const pz = Number.isFinite(z) ? z - b.cz : 0;
    const max = b.half * DOME_WALK_RATIO;
    const d = Math.hypot(px, pz);
    return d <= max
      ? { x: b.cx + px, z: b.cz + pz }
      : { x: b.cx + (px / d) * max, z: b.cz + (pz / d) * max };
  }
  const limit = b.half + WALK_MARGIN_M;
  const cx = Number.isFinite(x) ? x : b.cx;
  const cz = Number.isFinite(z) ? z : b.cz;
  return {
    x: clamp(cx, b.cx - limit, b.cx + limit),
    z: clamp(cz, b.cz - limit, b.cz + limit),
  };
}

/** Pushes a point out of every circle it overlaps (a few passes settle corners between neighbours). */
export function pushOut(
  x: number,
  z: number,
  radius: number,
  circles: readonly Circle[],
): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 3; pass += 1) {
    let moved = false;
    for (const c of circles) {
      const dx = px - c.x;
      const dz = pz - c.z;
      const min = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2);
      const nx = d > 1e-6 ? dx / d : 1;
      const nz = d > 1e-6 ? dz / d : 0;
      px = c.x + nx * min;
      pz = c.z + nz * min;
      moved = true;
    }
    if (!moved) break;
  }
  return { x: px, z: pz };
}

/** Mouse / touch look: `dx`, `dy` in pixels (a drag to the right turns the view to the right). */
export function look(pose: WalkPose, dxPx: number, dyPx: number): WalkPose {
  return {
    ...pose,
    yaw: pose.yaw - dxPx * WALK_LOOK_RAD_PER_PX,
    pitch: clamp(
      pose.pitch - dyPx * WALK_LOOK_RAD_PER_PX,
      -WALK_PITCH_LIMIT_RAD,
      WALK_PITCH_LIMIT_RAD,
    ),
  };
}

/** One frame of keyboard walking: move relative to the view, turn with Q / E, then bounds and collisions. */
export function walk(
  pose: WalkPose,
  keys: FlyKeys,
  dtSec: number,
  bounds: WalkBounds,
  obstacles: readonly Circle[],
  turnRate = 1.4,
): WalkPose {
  const dt = clamp(Number.isFinite(dtSec) ? dtSec : 0, 0, NAV_MAX_STEP_SEC);
  const tilt = keys.tilt ?? 0;
  if (
    dt === 0 ||
    (keys.forward === 0 && keys.right === 0 && keys.turn === 0 && tilt === 0)
  )
    return pose;
  const yaw = pose.yaw - keys.turn * turnRate * dt;
  const pitch = clamp(
    pose.pitch + tilt * WALK_KEY_LOOK_RAD_PER_SEC * dt,
    -WALK_PITCH_LIMIT_RAD,
    WALK_PITCH_LIMIT_RAD,
  );
  const speed = WALK_SPEED_MPS * (keys.fast ? WALK_FAST_FACTOR : 1) * dt;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const x = pose.x + keys.right * speed * cos - keys.forward * speed * sin;
  const z = pose.z - keys.right * speed * sin - keys.forward * speed * cos;
  const free = pushOut(x, z, WALKER_RADIUS_M, obstacles);
  const inside = clampToBounds(free.x, free.z, bounds);
  return { x: inside.x, z: inside.z, yaw, pitch };
}

/** Camera position and the point it looks at, for `camera.position` and `camera.lookAt`. */
/** `lift`: height of the ground under the walker (a bridge deck), metres. */
export function walkCamera(pose: WalkPose, lift = 0): {
  eye: { x: number; y: number; z: number };
  at: { x: number; y: number; z: number };
} {
  const cosP = Math.cos(pose.pitch);
  return {
    eye: { x: pose.x, y: lift + EYE_HEIGHT_M, z: pose.z },
    at: {
      x: pose.x - Math.sin(pose.yaw) * cosP,
      y: lift + EYE_HEIGHT_M + Math.sin(pose.pitch),
      z: pose.z - Math.cos(pose.yaw) * cosP,
    },
  };
}

/** Duration of the Superman landing (s), height it starts from (m) and how far behind the target it starts (m). */
export const LANDING_SEC = 1.8;
const LANDING_HEIGHT_M = 70;
const LANDING_BACK_M = 35;
const LANDING_PITCH_RAD = -1.0;

/** Camera of the landing at progress `k` in [0, 1]: a dive from above and behind that levels out at eye height. */
export function landingCamera(
  pose: WalkPose,
  k: number,
): ReturnType<typeof walkCamera> {
  const e = 1 - (1 - clamp(k, 0, 1)) ** 3; // fast dive, soft arrival
  const left = 1 - e;
  const sin = Math.sin(pose.yaw);
  const cos = Math.cos(pose.yaw);
  const pitch = LANDING_PITCH_RAD * left + pose.pitch * e;
  const back = LANDING_BACK_M * left;
  const eye = {
    x: pose.x + sin * back,
    y: EYE_HEIGHT_M + LANDING_HEIGHT_M * left,
    z: pose.z + cos * back,
  };
  const cosP = Math.cos(pitch);
  return {
    eye,
    at: {
      x: eye.x - sin * cosP,
      y: eye.y + Math.sin(pitch),
      z: eye.z - cos * cosP,
    },
  };
}

/**
 * Collision circles of everything solid that stands at `t`, in world metres. `scale` is the root scale and `anchor`
 * the plate centre. A shape's footprint is its half width in plate units, as the instance is scaled by it. City
 * buildings, trees and bushes own several spots of the city plan (the companions built after the first one), and cars,
 * bicycles and animals on the ground are where they are at `t`, not where they landed.
 */
export function obstaclesAt(
  plan: SpawnPlan,
  t: number,
  scale: number,
  anchor: { x: number; z: number },
): Circle[] {
  const recipeFootprint = new Map(
    plan.template.recipes.map((r) => [`recipe:${r.name}`, r.footprint]),
  );
  const city = templateHasCity(plan.template)
    ? cityOf(plan.template, plan.seed)
    : null;
  const moving = crowdOf(plan);
  const poses =
    moving.items.length > 0 ? crowdPosesAt(plan, moving.items, t) : null;
  const out: Circle[] = [];
  const at = (x: number, z: number, radius: number): void => {
    out.push({
      x: anchor.x + x * scale,
      z: anchor.z + z * scale,
      r: radius * scale * (city ? 1 : IMMERSIVE_OBJECT_SCALE),
    });
  };
  for (const record of plan.records) {
    if (record.landAt > t) continue;
    if (moving.indices.has(record.index)) {
      const pose = poses?.get(record.index);
      // Fliers, swimmers off the ground and objects that have left are not in the walker's way.
      if (
        pose &&
        !pose.hidden &&
        pose.y * scale < 2.5 &&
        !AIR_KINDS.has(record.kind)
      )
        at(
          pose.x,
          pose.z,
          ((city && CITY_FOOTPRINT[record.kind] !== undefined ? CITY_FOOTPRINT[record.kind]! * city.propScale : 0) ||
            KIND_FOOTPRINT[record.kind] ||
            RECIPE_FOOTPRINT) / 2,
        );
      continue;
    }
    const cls = city ? isCityKind(record.kind) : null;
    if (city && cls && record.siteTo - record.siteFrom >= 1) {
      const pool = townPool(city, cls);
      const span = record.siteTo - record.siteFrom;
      for (let j = record.siteFrom; j < record.siteTo; j += 1) {
        const spot = pool[j];
        if (!spot) break;
        if (
          record.landAt +
            ((j - record.siteFrom) / span) * COMPANION_SPREAD_SEC >
          t
        )
          continue;
        const recipeFp = recipeFootprint.get(record.kind) ?? RECIPE_FOOTPRINT;
        const half =
          record.kind.startsWith("recipe:")
            ? ((townFootprint(record.kind, recipeFp) ?? recipeFp) *
                (MODELS[record.kind]?.scale ?? 1)) /
              2
            : cls === "building"
              ? (BUILDING_VARIANT_FOOTPRINT[
                  (spot as (typeof city.lots)[number]).variant
                ] ?? 0.4) * 0.6
              : (CITY_FOOTPRINT[record.kind] !== undefined
                  ? CITY_FOOTPRINT[record.kind]! * city.propScale
                  : (KIND_FOOTPRINT[record.kind] ?? RECIPE_FOOTPRINT)) / 2;
        at(spot.x, spot.z, half);
      }
      continue;
    }
    const recipeFp = recipeFootprint.get(record.kind) ?? RECIPE_FOOTPRINT;
    const footprint =
      record.kind.startsWith("recipe:")
        ? (townFootprint(record.kind, recipeFp) ?? recipeFp) *
          (MODELS[record.kind]?.scale ?? 1)
        : KIND_FOOTPRINT[record.kind] ??
          recipeFootprint.get(record.kind) ??
          RECIPE_FOOTPRINT;
    at(record.target.x, record.target.z, footprint / 2);
  }
  return out;
}

const AIR_KINDS: ReadonlySet<string> = new Set(["airplane", "cloud"]);
const crowdCache = new WeakMap<
  object,
  { items: CrowdItem[]; indices: Set<number> }
>();

function crowdOf(plan: SpawnPlan): {
  items: CrowdItem[];
  indices: Set<number>;
} {
  let hit = crowdCache.get(plan);
  if (!hit) {
    const items = crowdItemsOf(plan, () => 0);
    hit = { items, indices: new Set(items.map((i) => i.index)) };
    crowdCache.set(plan, hit);
  }
  return hit;
}
