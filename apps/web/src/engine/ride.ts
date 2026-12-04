/**
 * Ride view (V01): where a passenger of a train sits at time `t`, in plate units. Pure in the city and the time, so a
 * seek or a pause gives the same seat. The route follows the transit of the town: the straight metro lines A and B of
 * a grid plan, the closed loop of a free plan (citadel, wheel, organic…). The seat is the front cab of the first train.
 */
import { BUILDING_VARIANT_FOOTPRINT, BUILDING_VARIANT_HEIGHT, townPool, type City, type Lot } from './city';
import { RECIPE_HEIGHT } from './constants';
import type { StreetTraffic } from './traffic';
import { cabinAt, cableCar, CAR_LENGTH, loopFrame, loopTrainAt, LOOP_TRAINS, metroLines, metroLoop, TRACK_OFFSET, trainAt } from './transit';

/** The eye above the rails, in transit units (the window band of the car). */
export const RIDE_EYE = 0.062;
/** How far forward of the middle of the front car the passenger sits (share of a car length). */
const SEAT_FORWARD = 0.3;
/** Where the passenger's eye hangs below the rope (transit units): the middle of the glazed band of `cable_cabin` (its
 * origin is the top of the carriage, on the rope; 0.43 of its 1.06 height, fitted 0.84 long to `CABIN_SIZE` 0.18 in
 * `transit-view.ts`). At 0.16 the eye sat at the floor and saw the floor tilt with the sway. */
const CABIN_EYE_DROP = 0.13;
/** Time steps (s) used to read the heading of a cabin from its motion, the last one longer than a stop at a station. */
const CABLE_PROBES = [0.2, 1, 3, 8, 16];

/** The eye of a driver above the road, in plate units for a car of `propScale` 1. */
const CAR_EYE = 0.044; // 1.1 m on a 4.26 m car of 0.17 plate units: the eye of a roadster driver (`build_ride_car.py`)
/** Ride the first car from the song start: the search for the first instant it is on the road, step (s) and horizon (s). */
const CAR_SCAN_STEP = 0.5;
const CAR_SCAN_END = 600;

/** Trains of a metro line (`transit-view.ts` draws two, half a cycle apart) and street cars offered as routes. */
const METRO_TRAINS = 2;
const RIDE_CARS = 4;

/** Half the distance over which the loop heading is measured (plate metres), so a polyline corner is not a jolt. */
const LOOP_LOOK = 0.2;

export interface RidePose {
  /** Eye position, plate units. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Unit heading of the train on the ground plane. */
  readonly hx: number;
  readonly hz: number;
  readonly moving: boolean;
}

export interface RideRoute {
  /** `metro-A`, `metro-B`, `loop`, `cable`, `car` or `tour` (`engine/tour.ts`). */
  readonly id: string;
  readonly kind: 'line' | 'loop' | 'cable' | 'car' | 'tour';
  /** Length of the vehicle in plate units (the halo and the follow camera are scaled from it). */
  readonly size: number;
  /** The pose of the seat at time `t`. */
  readonly at: (t: number) => RidePose;
  /** What the ride sounds like (R10): wheels on rails, tyres on the road, water round a submarine, wind round a cabin or an airship. */
  readonly sound: RideSoundKind;
  /** The stop the vehicle waits at at time `t` (the place on the ground below it, plate units), or null while it runs. Pure in `t`. */
  readonly stopAt: (t: number) => RideStop | null;
}

export type RideSoundKind = 'rail' | 'road' | 'water' | 'air';

/** A stop of a route: where a passenger can get off, on the ground below the vehicle (plate units). */
export interface RideStop {
  readonly x: number;
  readonly z: number;
}

/** The stop of a vehicle that halts at stations: the ground below the seat while it is still. */
export const stopWhenStill = (at: (t: number) => RidePose) => (t: number): RideStop | null => {
  const p = at(t);
  return p.moving ? null : { x: p.x, z: p.z };
};

/** The routes of a city: the metro when the template has one (`metro`) and the town is big enough, the cable car of any town that has one. Pure. */
/** A route with its stops: a vehicle that halts (train, cabin, pod) can be left while it is still; a street car never stops. */
const withStops = (route: Omit<RideRoute, 'stopAt' | 'sound'>): RideRoute => ({
  ...route,
  sound: route.kind === 'car' ? 'road' : route.kind === 'cable' ? 'air' : 'rail',
  stopAt: route.kind === 'car' ? () => null : stopWhenStill(route.at),
});

export function rideRoutes(city: City, metro: boolean, traffic: StreetTraffic | null = null): RideRoute[] {
  const k = city.transitScale;
  const routes: RideRoute[] = [];
  // The first vehicle of a kind keeps its plain id (`metro-A`, `loop`, `cable`, `car`); the next ones get `-1`, `-2`…
  const idOf = (base: string, index: number): string => (index === 0 ? base : `${base}-${index}`);
  for (const line of metro ? metroLines(city) : []) {
    if (line.id === 'C') continue; // the ring sides are short pieces of one ring: not a trip
    for (let index = 0; index < METRO_TRAINS; index += 1) {
      routes.push(withStops({
        id: idOf(`metro-${line.id}`, index),
        kind: 'line',
        size: CAR_LENGTH * k,
        at: (t) => {
          const tr = trainAt(line, index, t);
          const along = line.axis === 'x';
          const u = tr.u + tr.dir * CAR_LENGTH * k * (1 + SEAT_FORWARD);
          const across = line.at + tr.side * TRACK_OFFSET * k; // its own track, on the right of the direction of travel
          return {
            x: along ? u : across,
            y: (line.height + RIDE_EYE) * k,
            z: along ? across : u,
            hx: along ? tr.dir : 0,
            hz: along ? 0 : tr.dir,
            moving: tr.moving,
          };
        },
      }));
    }
  }
  const loop = metro ? metroLoop(city) : null;
  if (loop) {
    for (let index = 0; index < LOOP_TRAINS; index += 1) {
      routes.push(withStops({
        id: idOf('loop', index),
        kind: 'loop',
        size: CAR_LENGTH * k,
        at: (t) => {
          const tr = loopTrainAt(loop, index, t);
          const s = tr.s + CAR_LENGTH * k * (1 + SEAT_FORWARD);
          const here = loopFrame(loop, s);
          const back = loopFrame(loop, s - LOOP_LOOK);
          const ahead = loopFrame(loop, s + LOOP_LOOK);
          const dx = ahead.x - back.x;
          const dz = ahead.z - back.z;
          const len = Math.hypot(dx, dz) || 1;
          return { x: here.x, y: (loop.height + RIDE_EYE) * k, z: here.z, hx: dx / len, hz: dz / len, moving: tr.moving };
        },
      }));
    }
  }
  const car = cableCar(city);
  if (car) {
    for (const index of [0, 1] as const) {
      routes.push(withStops({
        id: idOf('cable', index),
        kind: 'cable',
        size: CAR_LENGTH * k * 0.6,
        at: (t) => {
          const c = cabinAt(car, index, t);
          // The heading is the way the cabin last moved: read it from the position a moment before (a moment after at the start).
          let dx = 0;
          let dz = 0;
          for (const dt of CABLE_PROBES) {
            const before = cabinAt(car, index, t - dt);
            dx = c.x - before.x;
            dz = c.z - before.z;
            if (Math.hypot(dx, dz) > 1e-4) break;
          }
          const len = Math.hypot(dx, dz);
          const known = len > 1e-4; // a cabin that never moved (t = 0 of a still clock) faces east
          return { x: c.x, y: c.y - CABIN_EYE_DROP * k, z: c.z, hx: known ? dx / len : 1, hz: known ? dz / len : 0, moving: c.moving };
        },
      }));
    }
  }
  for (let slot = 0; traffic && slot < Math.min(traffic.caps.car, RIDE_CARS); slot += 1) {
    // A car of the street traffic. It joins the road once the city has reached its route: until then it waits at its first place.
    let first: number | null = null;
    const start = (): number => {
      if (first === null) {
        first = CAR_SCAN_END;
        for (let s = 0; s < CAR_SCAN_END; s += CAR_SCAN_STEP) if (traffic.poseAt('car', slot, s)) { first = s; break; }
      }
      return first;
    };
    const eye = CAR_EYE * city.propScale;
    const pose = (t: number): { x: number; y: number; z: number; moving: boolean } | null => {
      const p = traffic.poseAt('car', slot, Math.max(t, start()));
      return p ? { x: p.x, y: p.y + eye, z: p.z, moving: true } : null;
    };
    if (!pose(start())) continue;
    routes.push(withStops({
      id: idOf('car', slot),
      kind: 'car',
      size: CAR_EYE * city.propScale * 4,
      at: (t) => {
        const here = pose(t)!;
        // The heading is the way the car last moved (at a red light it keeps facing the road ahead).
        let dx = 0;
        let dz = 0;
        for (const dt of CABLE_PROBES) {
          const before = pose(t - dt);
          if (!before) continue;
          dx = here.x - before.x;
          dz = here.z - before.z;
          if (Math.hypot(dx, dz) > 1e-4) break;
        }
        const len = Math.hypot(dx, dz);
        const known = len > 1e-4;
        return { ...here, hx: known ? dx / len : 1, hz: known ? dz / len : 0, moving: known };
      },
    }));
  }
  return routes;
}

/** Gap kept between the follow camera and a wall (plate metres). */
const CHASE_WALL_GAP = 0.05;

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * How much of the way from the vehicle (`from`) to the follow camera (`to`) is free of buildings, from 0 to 1 (plate units).
 * The ray is tested against the footprint box of every lot, as tall as its highest possible building. Pure in the city.
 */
export function chaseClearance(city: City, from: Vec3, to: Vec3): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dy, dz);
  if (length < 1e-6) return 1;
  let nearest = 1;
  for (const spot of townPool(city, 'building')) {
    const lot = spot as Lot;
    const half = (BUILDING_VARIANT_FOOTPRINT[lot.variant] ?? 0.4) * 0.5;
    const top = (RECIPE_HEIGHT.base + RECIPE_HEIGHT.extra) * (BUILDING_VARIANT_HEIGHT[lot.variant] ?? 1);
    // slab test against the box [x ± half] × [0, top] × [z ± half]
    let t0 = 0;
    let t1 = nearest;
    const slabs: ReadonlyArray<readonly [number, number, number, number]> = [
      [from.x, dx, lot.x - half, lot.x + half],
      [from.y, dy, 0, top],
      [from.z, dz, lot.z - half, lot.z + half],
    ];
    let hit = true;
    for (const [o, d, lo, hi] of slabs) {
      if (Math.abs(d) < 1e-9) {
        if (o < lo || o > hi) {
          hit = false;
          break;
        }
        continue;
      }
      const a = (lo - o) / d;
      const b = (hi - o) / d;
      t0 = Math.max(t0, Math.min(a, b));
      t1 = Math.min(t1, Math.max(a, b));
      if (t0 > t1) {
        hit = false;
        break;
      }
    }
    if (hit) nearest = Math.min(nearest, t0);
  }
  return nearest >= 1 ? 1 : Math.max(0, nearest - CHASE_WALL_GAP / length);
}
