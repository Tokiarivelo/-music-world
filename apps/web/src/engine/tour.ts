/**
 * Tour line of a world without a town (V01): one closed ring round the world with pods that run on it, so the ride view
 * has something to board where there is no metro. The ring follows the shape of the world (circular); the domain and the
 * template decide the rest: a sea world gets the yellow submarine or the glass bathysphere pod, a sky, air or space world
 * the airship or the flying saucer; the rail is a round tube, a flat light band or a string of beads, tinted by the
 * template palette, and its radius and height differ a little from template to template. Everything is relative to the
 * world size and a pure function of the template and the time. The default plate keeps the reference image untouched: no
 * tour there, and none in a town (it has its metro).
 */
import { templateHasCity, worldSize } from './city';
import { hashSeed } from './prng';
import { templateKeepsPlate } from './town';
import type { WorldTemplate } from './types';
import { stopWhenStill, type RidePose, type RideRoute } from './ride';

export type TourDomain = 'sea' | 'sky';
export type TourVehicle = 'tour_sub' | 'tour_bathy' | 'tour_zeppelin' | 'tour_saucer';
export type RailStyle = 'tube' | 'band' | 'beads';

/**
 * The authored models (`scripts/blender/build_tour.py`), in model units: the fit the app applies (`side` is the longest
 * horizontal extent, `cx` the middle of the nose-to-tail extent, `minZ` the lowest point), the height `attach` of the
 * guide ring through the model, and where the passenger's eye is (`eyeX` along the nose, `eyeZ` up).
 */
export const TOUR_VEHICLES: Readonly<Record<TourVehicle, { domain: TourDomain; side: number; cx: number; minZ: number; attach: number; eyeX: number; eyeZ: number }>> = {
  tour_sub: { domain: 'sea', side: 1.067, cx: -0.0235, minZ: 0.035, attach: 0.17, eyeX: 0.05, eyeZ: 0.21 },
  tour_bathy: { domain: 'sea', side: 1.083, cx: 0.0283, minZ: -0.002, attach: 0.5, eyeX: 0, eyeZ: 0.6 },
  tour_zeppelin: { domain: 'sky', side: 1.03, cx: -0.015, minZ: 0.1, attach: 0.17, eyeX: 0.1, eyeZ: 0.2 },
  tour_saucer: { domain: 'sky', side: 1.014, cx: 0, minZ: -0.008, attach: 0.14, eyeX: 0, eyeZ: 0.32 },
};

const VEHICLES: Readonly<Record<TourDomain, readonly TourVehicle[]>> = { sea: ['tour_sub', 'tour_bathy'], sky: ['tour_zeppelin', 'tour_saucer'] };
const RAILS: readonly RailStyle[] = ['tube', 'band', 'beads'];

export interface Tour {
  readonly domain: TourDomain;
  readonly vehicle: TourVehicle;
  readonly rail: RailStyle;
  /** Ring radius, height of the ring above the ground and length of a pod, in plate units. */
  readonly radius: number;
  readonly height: number;
  readonly carLength: number;
  /** Speed along the ring (plate units per second) and length of the ring. */
  readonly speed: number;
  readonly length: number;
  /** Pods on the ring, and the gap between two of them (pod lengths). */
  readonly pods: number;
  readonly gap: number;
  /** Where the passenger's eye is from the middle of a pod: forward along the ring and up (plate units). */
  readonly eyeForward: number;
  readonly eyeUp: number;
  /** Template palette colour that tints the rail. */
  readonly tint: string;
}

/** Ring height above the ground (share of the world size): a sky ring flies above the tallest crystals and spires (seen: at 0.16 an airship ran through the crystals of Aurora Night). */
const HEIGHT_SHARE: Readonly<Record<TourDomain, number>> = { sea: 0.07, sky: 0.27 };
const CAR_SHARE = 0.035;
const SPEED_SHARE = 0.045;
/** The ring takes a lap of this many seconds at least, whatever the world size. */
const MIN_LAP_SEC = 70;
const PODS = 3;
const POD_GAP = 1.25;

/** The tour of a template, or null where there is none (a town, the default plate). */
export function tourOf(template: WorldTemplate): Tour | null {
  if (templateHasCity(template) || templateKeepsPlate(template)) return null;
  const size = worldSize(template);
  const domain: TourDomain = template.fx.environment === 'underwater' ? 'sea' : 'sky';
  const h = hashSeed(0x7041, template.id);
  const vehicle = VEHICLES[domain][h % 2]!;
  const rail = RAILS[(h >>> 1) % RAILS.length]!;
  const radius = size * (0.26 + 0.08 * (((h >>> 8) % 100) / 99)); // each template its own ring
  const height = size * HEIGHT_SHARE[domain] * (0.85 + 0.3 * (((h >>> 16) % 100) / 99));
  const carLength = size * CAR_SHARE;
  const length = 2 * Math.PI * radius;
  const v = TOUR_VEHICLES[vehicle];
  return {
    domain,
    vehicle,
    rail,
    radius,
    height,
    carLength,
    speed: Math.min(size * SPEED_SHARE, length / MIN_LAP_SEC),
    length,
    pods: PODS,
    gap: POD_GAP,
    eyeForward: ((v.eyeX - v.cx) / v.side) * carLength,
    eyeUp: ((v.eyeZ - v.attach) / v.side) * carLength,
    tint: template.palette.primary,
  };
}

/** Position and heading (radians, atan2(dz, dx)) at arc `s`, running counter-clockwise from above. */
export function tourFrame(tour: Tour, s: number): { x: number; z: number; angle: number } {
  const a = s / tour.radius;
  return { x: tour.radius * Math.cos(a), z: tour.radius * Math.sin(a), angle: a + Math.PI / 2 };
}

/** Stops of the line per lap, and how long the pods wait at each (seconds). The song starts at a stop, so the ride never begins with a jolt. */
export const TOUR_STOPS = 3;
export const TOUR_DWELL_SEC = 6;
/** A leg between two stops is run with a smoothstep, whose peak speed is 1.5 times its mean: the leg lasts 1.5x longer so the peak equals `tour.speed`. */
const LEG_STRETCH = 1.5;

const legOf = (tour: Tour): { spacing: number; travel: number; total: number } => {
  const spacing = tour.length / TOUR_STOPS;
  const travel = (LEG_STRETCH * spacing) / tour.speed;
  return { spacing, travel, total: travel + TOUR_DWELL_SEC };
};

/** True while the pods wait at a stop at time `t`. Pure. */
export const tourDwelling = (tour: Tour, t: number): boolean => {
  const { total } = legOf(tour);
  return Math.max(0, t) % total < TOUR_DWELL_SEC;
};

/**
 * Distance run by the lead of the line at time `t`: it waits `TOUR_DWELL_SEC` at every stop (a third of a lap), then eases
 * out, runs and eases into the next one. Every pod shares this run, shifted by its place in the line, so the line stops
 * and leaves as one. Pure and continuous, never faster than `tour.speed`.
 */
export const tourRun = (tour: Tour, t: number): number => {
  const { spacing, travel, total } = legOf(tour);
  const u = Math.max(0, t);
  const leg = Math.floor(u / total);
  const r = u - leg * total - TOUR_DWELL_SEC;
  if (r <= 0) return leg * spacing;
  const f = Math.min(1, r / travel);
  return leg * spacing + spacing * f * f * (3 - 2 * f);
};

/** Arc of the middle of pod `pod` at time `t` (pod 0 leads). */
export const podArc = (tour: Tour, pod: number, t: number): number => tourRun(tour, t) - pod * tour.gap * tour.carLength;

/** The route of the ride view: the passenger sits in the eye seat of pod `pod`. */
export function tourRoute(tour: Tour, pod = 0): RideRoute {
  const at = (t: number): RidePose => {
    const f = tourFrame(tour, podArc(tour, pod, t) + tour.eyeForward);
    return { x: f.x, y: tour.height + tour.eyeUp, z: f.z, hx: Math.cos(f.angle), hz: Math.sin(f.angle), moving: !tourDwelling(tour, t) };
  };
  return {
    id: `tour-${pod}`,
    kind: 'tour',
    size: tour.carLength,
    at,
    sound: tour.domain === 'sea' ? 'water' : 'air',
    stopAt: stopWhenStill(at),
  };
}

/** Every pod of the tour as a route, in order. */
export const tourRoutes = (tour: Tour): RideRoute[] => Array.from({ length: tour.pods }, (_, pod) => tourRoute(tour, pod));
