/**
 * Ride view (V01): where a passenger of a train sits at time `t`, in plate units. Pure in the city and the time, so a
 * seek or a pause gives the same seat. The route follows the transit of the town: the straight metro lines A and B of
 * a grid plan, the closed loop of a free plan (citadel, wheel, organic…). The seat is the front cab of the first train.
 */
import type { City } from './city';
import { cabinAt, cableCar, CAR_LENGTH, loopFrame, loopTrainAt, metroLines, metroLoop, trainAt } from './transit';

/** The eye above the rails, in transit units (the window band of the car). */
export const RIDE_EYE = 0.085;
/** How far forward of the middle of the front car the passenger sits (share of a car length). */
const SEAT_FORWARD = 0.3;
/** Where the passenger's eye hangs below the rope (transit units): the middle of the cabin. */
const CABIN_EYE_DROP = 0.16;
/** Time steps (s) used to read the heading of a cabin from its motion, the last one longer than a stop at a station. */
const CABLE_PROBES = [0.2, 1, 3, 8, 16];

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
  /** `metro-A`, `metro-B`, `loop` or `cable`. */
  readonly id: string;
  readonly kind: 'line' | 'loop' | 'cable';
  /** The pose of the seat at time `t`. */
  readonly at: (t: number) => RidePose;
}

/** The routes of a city: the metro when the template has one (`metro`) and the town is big enough, the cable car of any town that has one. Pure. */
export function rideRoutes(city: City, metro: boolean): RideRoute[] {
  const k = city.transitScale;
  const routes: RideRoute[] = [];
  for (const line of metro ? metroLines(city) : []) {
    if (line.id === 'C') continue; // the ring sides are short pieces of one ring: not a trip
    routes.push({
      id: `metro-${line.id}`,
      kind: 'line',
      at: (t) => {
        const tr = trainAt(line, 0, t);
        const along = line.axis === 'x';
        const u = tr.u + tr.dir * CAR_LENGTH * k * (1 + SEAT_FORWARD);
        return {
          x: along ? u : line.at,
          y: (line.height + RIDE_EYE) * k,
          z: along ? line.at : u,
          hx: along ? tr.dir : 0,
          hz: along ? 0 : tr.dir,
          moving: tr.moving,
        };
      },
    });
  }
  const loop = metro ? metroLoop(city) : null;
  if (loop) {
    routes.push({
      id: 'loop',
      kind: 'loop',
      at: (t) => {
        const tr = loopTrainAt(loop, 0, t);
        const s = tr.s + CAR_LENGTH * k * (1 + SEAT_FORWARD);
        const here = loopFrame(loop, s);
        const back = loopFrame(loop, s - LOOP_LOOK);
        const ahead = loopFrame(loop, s + LOOP_LOOK);
        const dx = ahead.x - back.x;
        const dz = ahead.z - back.z;
        const len = Math.hypot(dx, dz) || 1;
        return { x: here.x, y: (loop.height + RIDE_EYE) * k, z: here.z, hx: dx / len, hz: dz / len, moving: tr.moving };
      },
    });
  }
  const car = cableCar(city);
  if (car) {
    routes.push({
      id: 'cable',
      kind: 'cable',
      at: (t) => {
        const c = cabinAt(car, 0, t);
        // The heading is the way the cabin last moved: read it from the position a moment before (a moment after at the start).
        let dx = 0;
        let dz = 0;
        for (const dt of CABLE_PROBES) {
          const before = cabinAt(car, 0, t - dt);
          dx = c.x - before.x;
          dz = c.z - before.z;
          if (Math.hypot(dx, dz) > 1e-4) break;
        }
        const len = Math.hypot(dx, dz);
        const known = len > 1e-4; // a cabin that never moved (t = 0 of a still clock) faces east
        return { x: c.x, y: c.y - CABIN_EYE_DROP * k, z: c.z, hx: known ? dx / len : 1, hz: known ? dz / len : 0, moving: c.moving };
      },
    });
  }
  return routes;
}
