/**
 * Tour line of a world without a town (V01): one closed ring round the world with a vehicle that runs on it, so the
 * ride view has something to board where there is no metro. The ring follows the shape of the world (circular), its
 * height and vehicle follow the domain: a submarine gliding above the seabed of a sea world, a gondola ship floating
 * over a sky, air or space world. Everything is relative to the world size and a pure function of the time.
 * The default plate keeps the reference image untouched: no tour there, and no tour in a town (it has its metro).
 */
import { templateHasCity, worldSize } from './city';
import { templateKeepsPlate } from './town';
import type { WorldTemplate } from './types';
import type { RideRoute } from './ride';

export type TourDomain = 'sea' | 'sky';

export interface Tour {
  readonly domain: TourDomain;
  /** Ring radius, height of the ring above the ground and length of the vehicle, in plate units. */
  readonly radius: number;
  readonly height: number;
  readonly carLength: number;
  /** Speed along the ring (plate units per second). */
  readonly speed: number;
  readonly length: number;
}

/** Share of the world side taken by the ring radius, by world kind (a plate world: round the plate; a wide one: inside the filled area). */
const RING_SHARE = 0.3;
const HEIGHT_SHARE: Readonly<Record<TourDomain, number>> = { sea: 0.07, sky: 0.16 };
const CAR_SHARE = 0.035;
const SPEED_SHARE = 0.045;
/** The eye above the ring, in car lengths. */
const EYE_CARS = 0.35;
/** The ring takes a lap of this many seconds at least, whatever the world size. */
const MIN_LAP_SEC = 70;

/** The tour of a template, or null where there is none (a town, the default plate). */
export function tourOf(template: WorldTemplate): Tour | null {
  if (templateHasCity(template) || templateKeepsPlate(template)) return null;
  const size = worldSize(template);
  const domain: TourDomain = template.fx.environment === 'underwater' ? 'sea' : 'sky';
  const radius = size * RING_SHARE;
  const length = 2 * Math.PI * radius;
  return { domain, radius, height: size * HEIGHT_SHARE[domain], carLength: size * CAR_SHARE, speed: Math.min(size * SPEED_SHARE, length / MIN_LAP_SEC), length };
}

/** Position and heading (radians, atan2(dz, dx)) at arc `s`, running counter-clockwise from above. */
export function tourFrame(tour: Tour, s: number): { x: number; z: number; angle: number } {
  const a = s / tour.radius;
  return { x: tour.radius * Math.cos(a), z: tour.radius * Math.sin(a), angle: a + Math.PI / 2 };
}

/** Arc of the head of the vehicle at time `t`. */
export const tourHead = (tour: Tour, t: number): number => tour.speed * t;

/** The route of the ride view: the passenger sits in the front of the vehicle. */
export function tourRoute(tour: Tour): RideRoute {
  return {
    id: 'tour',
    kind: 'tour',
    at: (t) => {
      const f = tourFrame(tour, tourHead(tour, t));
      return { x: f.x, y: tour.height + tour.carLength * EYE_CARS, z: f.z, hx: Math.cos(f.angle), hz: Math.sin(f.angle), moving: true };
    },
  };
}
