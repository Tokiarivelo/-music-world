/**
 * Transit of a city (pure): two elevated metro lines crossing at the middle of the town (A along x, B along z, B lower
 * so A passes over it), each with stations in the middle of a block and trains that stop at every station and shuttle
 * back and forth; and a cable car (téléphérique) on pylons across the roofs, two cabins passing in the middle.
 * Everything is a pure function of the city and the time, so a seek gives the same picture.
 */
import { BUILDING_VARIANT_FOOTPRINT, streetGrid, type City, type Lot } from './city';
import type { Pt, RoadPath } from './road-paths';

export interface RailLine {
  /** A and B cross the whole city; C is the four sides of the ring line round it. */
  readonly id: 'A' | 'B' | 'C';
  readonly axis: 'x' | 'z';
  /** The street the line runs above: its coordinate across (z for axis x, x for axis z). */
  readonly at: number;
  readonly from: number;
  readonly to: number;
  /** Height of the rails above the ground (plate metres). */
  readonly height: number;
  /** Station centres along the line, sorted. */
  readonly stations: readonly number[];
  /** Positions along the line where a pillar stands (never on a crossing). */
  readonly pillars: readonly number[];
}

export const METRO_HEIGHT: Readonly<Record<'A' | 'B' | 'C', number>> = { A: 0.34, B: 0.16, C: 0.52 };
/** Half width of the viaduct: two tracks, one per direction (transit units). */
export const METRO_HALF_WIDTH = 0.145;
/** Distance of each track from the axis of the line (transit units): a train runs on the right of its direction. */
export const TRACK_OFFSET = 0.07;
/** Half width of the ring viaduct: one track, its trains all run the same way round. */
export const LOOP_HALF_WIDTH = 0.075;
export const CAR_LENGTH = 0.3;
export const TRAIN_CARS = 3;
export const STATION_LENGTH = TRAIN_CARS * CAR_LENGTH + 0.2;
const METRO_SPEED = 1.5;
const METRO_DWELL = 3;
/** Room kept between the end of a line and the edge of the town. */
const END_MARGIN = 0.8;

const uniqueSorted = (values: readonly number[]): number[] => [...new Set(values)].sort((a, b) => a - b);

function nearest(values: readonly number[], target: number): number {
  return values.reduce((best, v) => (Math.abs(v - target) < Math.abs(best - target) ? v : best), values[0]!);
}

/** The metro lines of a city, or none when the city is too small. Pure in the city. */
export function metroLines(city: City): RailLine[] {
  const { xs, zs } = streetGrid(city); // streets running along z sit at these x
  if (xs.length < 3 || zs.length < 5) return []; // the avenues of a city with an urban norm are few
  const limit = city.limit - END_MARGIN;
  const make = (id: 'A' | 'B' | 'C', axis: 'x' | 'z', at: number, cross: readonly number[], span: number, maxStations: number): RailLine => {
    const inside = cross.filter((c) => Math.abs(c) <= span);
    const from = inside[0]! - 0.3;
    const to = inside[inside.length - 1]! + 0.3;
    // stations: the middle of the blocks, spread over the line
    const mids = inside.slice(0, -1).map((c, i) => (c + inside[i + 1]!) / 2);
    const count = Math.min(maxStations, mids.length);
    const stations = Array.from({ length: count }, (_, k) => mids[Math.round(((k + 0.5) / count) * mids.length - 0.5)]!);
    const pillars: number[] = [];
    for (let u = from + 0.5; u < to - 0.2; u += 0.75) {
      if (cross.some((c) => Math.abs(c - u) < (axis === 'x' ? city.avenueHalf : city.streetHalf) + 0.14)) continue; // never in a crossing
      if (stations.some((s) => Math.abs(s - u) < (STATION_LENGTH * city.transitScale) / 2)) continue; // the station has its own supports
      pillars.push(u);
    }
    return { id, axis, at, from, to, height: METRO_HEIGHT[id], stations: uniqueSorted(stations), pillars };
  };
  const chord = (at: number): number => Math.sqrt(Math.max(0, limit * limit - at * at)); // half the length of the town along a street at `at`
  const az = nearest(zs, 0);
  const bx = nearest(xs, 0);
  const lines = [make('A', 'x', az, xs, chord(az), 6), make('B', 'z', bx, zs, chord(bx), 6)];
  // The ring: a rectangle on the biggest avenue pair and cross-street pair whose corner still lies inside the town.
  let best: [number, number] | null = null;
  for (const rx of xs.filter((x) => x > 0)) {
    for (const rz of zs.filter((z) => z > 0)) {
      if (Math.hypot(rx, rz) > limit - 0.3 || (best && rx + rz <= best[0] + best[1])) continue;
      best = [rx, rz];
    }
  }
  if (best && best[0] > 3 && best[1] > 3) {
    const [rx, rz] = best;
    for (const sign of [-1, 1]) {
      lines.push(make('C', 'x', sign * rz, xs, rx, 3)); // the two sides along x, between the two avenues of the ring
      lines.push(make('C', 'z', sign * rx, zs, rz, 3));
    }
  }
  return lines;
}

/** A trip back and forth between stops: where, which way, and whether it is moving. Eased at both ends of each leg. */
export function shuttle(stops: readonly number[], speed: number, dwell: number, t: number, phase = 0): { u: number; dir: 1 | -1; moving: boolean; side: number } {
  if (stops.length < 2) return { u: stops[0] ?? 0, dir: 1, moving: false, side: 1 };
  const order = [...stops.keys(), ...[...stops.keys()].slice(1, -1).reverse()]; // 0 1 2 3 2 1
  const legs = order.map((from, i) => {
    const to = order[(i + 1) % order.length]!;
    const a = stops[from]!;
    const b = stops[to]!;
    return { a, b, travel: Math.abs(b - a) / speed };
  });
  const cycle = legs.reduce((sum, l) => sum + l.travel + dwell, 0);
  let clock = (((t + phase * cycle) % cycle) + cycle) % cycle;
  const last = stops.length - 1;
  for (const [i, leg] of legs.entries()) {
    const dir = leg.b >= leg.a ? 1 : -1;
    // `side`: which track (+1 / -1, the right of the direction of travel). Leaving a terminus the train crosses over from the
    // track it came in on, during the first half of the leg; it waits at the terminus on its arrival track.
    const turns = order[i] === 0 || order[i] === last;
    if (clock < dwell) return { u: leg.a, dir, moving: false, side: turns ? -dir : dir };
    clock -= dwell;
    if (clock < leg.travel) {
      const f = clock / leg.travel;
      const eased = f * f * (3 - 2 * f);
      const g = turns ? Math.min(1, f / 0.5) : 1;
      return { u: leg.a + (leg.b - leg.a) * eased, dir, moving: true, side: dir * (turns ? 2 * (g * g * (3 - 2 * g)) - 1 : 1) };
    }
    clock -= leg.travel;
  }
  return { u: legs[0]!.a, dir: 1, moving: false, side: 1 };
}

/** The train of a line at `t`: its head position along the line and its direction. Two trains per line, half a cycle apart. */
export function trainAt(line: RailLine, index: number, t: number): { u: number; dir: 1 | -1; moving: boolean; side: number } {
  return shuttle(line.stations, METRO_SPEED, METRO_DWELL, t, index * 0.5 + (line.id === 'B' ? 0.17 : line.id === 'C' ? 0.31 : 0));
}

// ---- loop line -------------------------------------------------------------------------------------------------

/**
 * A closed metro line along a ring road of a free plan (citadel, wheel, organic…): where `metroLines` follows the straight
 * grid streets, this one follows a polyline. Stations are arc positions; trains stop at each and go round.
 */
export interface LoopLine {
  readonly id: 'C';
  /** The ring, closed (the last point is the first). */
  readonly pts: readonly Pt[];
  /** Arc length at each point (`cum[0]` = 0, the last = `length`). */
  readonly cum: readonly number[];
  readonly length: number;
  readonly height: number;
  /** Arc positions of the stations, sorted. */
  readonly stations: readonly number[];
  /** Arc positions of the pillars (never on a road crossing, never inside a station). */
  readonly pillars: readonly number[];
}

const LOOP_STATIONS = 4;
/** Room kept either side of a crossing road, besides its half width (plate metres). */
const LOOP_CROSSING_MARGIN = 0.14;

const meanRadius = (path: RoadPath): number => path.pts.reduce((sum, [x, z]) => sum + Math.hypot(x, z), 0) / Math.max(1, path.pts.length);

function distanceToPath(x: number, z: number, path: RoadPath): number {
  let best = Infinity;
  for (let i = 1; i < path.pts.length; i += 1) {
    const [ax, az] = path.pts[i - 1]!;
    const [bx, bz] = path.pts[i]!;
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len2));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

const headingOf = (a: Pt, b: Pt): number => Math.atan2(b[1] - a[1], b[0] - a[0]);

/** Position and heading (radians, atan2(dz, dx)) of the loop at arc `s` (wraps). Pure. */
export function loopFrame(loop: Pick<LoopLine, 'pts' | 'cum' | 'length'>, s: number): { x: number; z: number; angle: number } {
  const L = loop.length;
  const arc = ((s % L) + L) % L;
  let i = 1;
  while (i < loop.cum.length - 1 && loop.cum[i]! <= arc) i += 1;
  const a = loop.pts[i - 1]!;
  const b = loop.pts[i]!;
  const f = (arc - loop.cum[i - 1]!) / Math.max(1e-9, loop.cum[i]! - loop.cum[i - 1]!);
  return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, angle: headingOf(a, b) };
}

/**
 * Point `i` of the closed ring (wraps): its position, the mean heading of the two segments that meet there, and the
 * miter factor (1 / cos of half the turn) by which a ribbon's offset grows so the edges stay joined.
 */
export function loopVertex(loop: Pick<LoopLine, 'pts'>, i: number): { x: number; z: number; angle: number; miter: number } {
  const n = loop.pts.length - 1; // the last point repeats the first
  const k = ((i % n) + n) % n;
  const here = loop.pts[k]!;
  const prev = loop.pts[(k - 1 + n) % n]!;
  const next = loop.pts[(k + 1) % n]!;
  const a0 = headingOf(prev, here);
  const turn = Math.atan2(Math.sin(headingOf(here, next) - a0), Math.cos(headingOf(here, next) - a0));
  return { x: here[0], z: here[1], angle: a0 + turn / 2, miter: 1 / Math.max(0.3, Math.cos(turn / 2)) };
}

/** The loop of a city: on the middle ring road of a free plan with at least two rings; null otherwise. Pure in the city. */
export function metroLoop(city: City): LoopLine | null {
  if (!city.free) return null;
  const rings = city.paths.filter((p) => p.kind === 'ring' && p.pts.length > 8).sort((a, b) => meanRadius(a) - meanRadius(b));
  if (rings.length < 2) return null;
  const ring = rings[Math.floor(rings.length / 2)]!;
  const cum = [0];
  for (let i = 1; i < ring.pts.length; i += 1) cum.push(cum[i - 1]! + Math.hypot(ring.pts[i]![0] - ring.pts[i - 1]![0], ring.pts[i]![1] - ring.pts[i - 1]![1]));
  const length = cum[cum.length - 1]!;
  const others = city.paths.filter((p) => p !== ring);
  const clear = (s: number, margin: number): boolean => {
    const f = loopFrame({ pts: ring.pts, cum, length }, s);
    return others.every((o) => distanceToPath(f.x, f.z, o) > o.half + margin);
  };
  const stations: number[] = [];
  for (let k = 0; k < LOOP_STATIONS; k += 1) {
    const base = ((k + 0.5) / LOOP_STATIONS) * length;
    // nudge a station off a crossing road: try along the ring, alternately either side
    let found = base;
    for (let step = 0; step < 12; step += 1) {
      const cand = base + (step % 2 === 0 ? 1 : -1) * Math.ceil(step / 2) * 0.35;
      if (clear(cand, STATION_LENGTH * city.transitScale * 0.5 + LOOP_CROSSING_MARGIN)) {
        found = cand;
        break;
      }
    }
    stations.push(((found % length) + length) % length);
  }
  stations.sort((a, b) => a - b);
  const pillars: number[] = [];
  const arcDist = (a: number, b: number): number => {
    const d = Math.abs(a - b) % length;
    return Math.min(d, length - d);
  };
  for (let s = 0.4; s < length - 0.2; s += 0.75) {
    if (!clear(s, LOOP_CROSSING_MARGIN)) continue;
    if (stations.some((st) => arcDist(st, s) < (STATION_LENGTH * city.transitScale) / 2)) continue;
    pillars.push(s);
  }
  return { id: 'C', pts: ring.pts, cum, length, height: METRO_HEIGHT.B + 0.18, stations, pillars };
}

/** Trains per loop: spaced evenly round it. */
export const LOOP_TRAINS = 3;

/** A train of the loop at `t`: arc position of its head, and whether it moves. Stops at every station, eased like `shuttle`. */
export function loopTrainAt(loop: LoopLine, index: number, t: number): { s: number; moving: boolean } {
  const st = loop.stations;
  if (st.length < 2) return { s: 0, moving: false };
  const legs = st.map((a, i) => {
    const b = i + 1 < st.length ? st[i + 1]! : st[0]! + loop.length;
    return { a, b, travel: (b - a) / METRO_SPEED };
  });
  const cycle = legs.reduce((sum, l) => sum + l.travel + METRO_DWELL, 0);
  let clock = ((((t + (index / LOOP_TRAINS) * cycle) % cycle) + cycle) % cycle);
  for (const leg of legs) {
    if (clock < METRO_DWELL) return { s: leg.a, moving: false };
    clock -= METRO_DWELL;
    if (clock < leg.travel) {
      const f = clock / leg.travel;
      return { s: leg.a + (leg.b - leg.a) * (f * f * (3 - 2 * f)), moving: true };
    }
    clock -= leg.travel;
  }
  return { s: legs[0]!.a, moving: false };
}

// ---- cable car -------------------------------------------------------------------------------------------------

export interface CableCar {
  /** Where the rope rests at each pylon (plate x, z), from the lower station to the upper one: the cabins run under these. */
  readonly pylons: readonly (readonly [number, number])[];
  /** Feet of the pylon towers: beside the rope, so a cabin passes the tower instead of going through it (a cross arm reaches
   * from the top of the tower out to the rope, as on a real aerial tramway). */
  readonly feet: readonly (readonly [number, number])[];
  /** Height of the cable at a pylon, and how far it sags between two. */
  readonly height: number;
  readonly sag: number;
  /** Cumulative length at each pylon, and the total. */
  readonly arc: readonly number[];
  readonly length: number;
}

export const CABLE_HEIGHT = 1.05;
const CABLE_SPEED = 0.9;
const CABLE_DWELL = 5;
export const CABIN_DROP = 0.16;
/** How far the rope runs beside the tower axis (transit units): half a cabin, the tower half width at its foot and a margin. */
export const PYLON_SIDE = 0.15;

/** A cable car across the roofs: pylons on the corner sidewalks of crossings on a diagonal, or null when there is no room. Pure in the city. */
export function cableCar(city: City): CableCar | null {
  const { xs, zs } = streetGrid(city);
  if (zs.length < 8) return null;
  const cornerX = city.avenueHalf + 0.08;
  const cornerZ = city.streetHalf + 0.08;
  const pylons: Array<readonly [number, number]> = [];
  const lo = Math.floor(zs.length * 0.18);
  const hi = Math.ceil(zs.length * 0.5);
  for (let i = lo; i <= hi; i += xs.length < zs.length ? 2 : 3) { // a grid with few avenues needs closer pylons to get three
    // along the diagonal of the grid: the x line is the one at the same share of the way as the z line
    const j = Math.min(zs.length - 1, Math.round(i * 0.8) + 3);
    const x = xs[Math.min(xs.length - 1, Math.round((i / (zs.length - 1)) * (xs.length - 1)))]! + cornerX;
    const z = zs[j]! + cornerZ;
    if (Math.hypot(x, z) < city.half * 0.88) pylons.push([x, z]);
  }
  if (pylons.length < 3) return null;
  // The towers stand on the corner sidewalks; the rope runs beside them, over the street (never through a tower).
  const [fx, fz] = pylons[0]!;
  const [lx, lz] = pylons[pylons.length - 1]!;
  const len = Math.hypot(lx - fx, lz - fz) || 1;
  const side = PYLON_SIDE * city.transitScale;
  const nx = (lz - fz) / len;
  const nz = -(lx - fx) / len;
  const rope = pylons.map(([x, z]) => [x - nx * side, z - nz * side] as const);
  const arc = [0];
  for (let i = 1; i < rope.length; i += 1) arc.push(arc[i - 1]! + Math.hypot(rope[i]![0] - rope[i - 1]![0], rope[i]![1] - rope[i - 1]![1]));
  return { pylons: rope, feet: pylons, height: CABLE_HEIGHT * city.transitScale, sag: 0.1, arc, length: arc[arc.length - 1]! };
}

/** Where the cable is at arc length `s`: plate x, y, z (the cable sags between two pylons). */
export function cablePoint(car: CableCar, s: number): { x: number; y: number; z: number } {
  const clamped = Math.min(car.length, Math.max(0, s));
  let i = 1;
  while (i < car.arc.length - 1 && car.arc[i]! < clamped) i += 1;
  const a = car.pylons[i - 1]!;
  const b = car.pylons[i]!;
  const span = car.arc[i]! - car.arc[i - 1]!;
  const f = span > 0 ? (clamped - car.arc[i - 1]!) / span : 0;
  return { x: a[0] + (b[0] - a[0]) * f, y: car.height - car.sag * Math.sin(Math.PI * f), z: a[1] + (b[1] - a[1]) * f };
}

/** A cabin of the car at `t` (index 0 and 1 are on opposite ends of the cable and pass in the middle): its point on the cable and its sway. */
export function cabinAt(car: CableCar, index: 0 | 1, t: number): { x: number; y: number; z: number; sway: number; moving: boolean } {
  const trip = shuttle([0, car.length], CABLE_SPEED, CABLE_DWELL, t);
  const s = index === 0 ? trip.u : car.length - trip.u;
  const p = cablePoint(car, s);
  return { ...p, sway: trip.moving ? 0.05 * Math.sin(t * 1.7 + index * 2) : 0, moving: trip.moving };
}

/** A straight stretch of line seen from above: its ends (plate metres) and half width, where no building may stand. */
export interface Corridor {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
  readonly half: number;
}

/** Room kept between a building wall and the vehicle gauge (plate metres). */
const CORRIDOR_MARGIN = 0.03;

/** The metro viaducts and the cable span of a city, as corridors. Pure in the city. */
export function transitCorridors(city: City): Corridor[] {
  const out: Corridor[] = [];
  const metro = METRO_HALF_WIDTH * city.transitScale + CORRIDOR_MARGIN;
  for (const l of metroLines(city)) {
    out.push(l.axis === 'x' ? { ax: l.from, az: l.at, bx: l.to, bz: l.at, half: metro } : { ax: l.at, az: l.from, bx: l.at, bz: l.to, half: metro });
  }
  const car = cableCar(city);
  if (car) {
    const half = PYLON_SIDE * city.transitScale + CORRIDOR_MARGIN;
    for (let i = 1; i < car.pylons.length; i += 1) {
      out.push({ ax: car.pylons[i - 1]![0], az: car.pylons[i - 1]![1], bx: car.pylons[i]![0], bz: car.pylons[i]![1], half });
    }
  }
  return out;
}

function distToSegment(c: Corridor, x: number, z: number): number {
  const dx = c.bx - c.ax;
  const dz = c.bz - c.az;
  const len2 = dx * dx + dz * dz;
  const f = len2 > 0 ? Math.min(1, Math.max(0, ((x - c.ax) * dx + (z - c.az) * dz) / len2)) : 0;
  return Math.hypot(x - (c.ax + dx * f), z - (c.az + dz * f));
}

/** Whether the footprint of a lot reaches a corridor (a circle round the lot, in plan). */
export function lotOnCorridor(lot: Pick<Lot, 'x' | 'z' | 'variant'>, corridors: readonly Corridor[]): boolean {
  const radius = (BUILDING_VARIANT_FOOTPRINT[lot.variant] ?? 0.4) * 0.5 * Math.SQRT2;
  return corridors.some((c) => distToSegment(c, lot.x, lot.z) < c.half + radius);
}

const freeLotsCache = new WeakMap<City, readonly Lot[]>();
/** The lots a town may build on: those the metro viaducts and the cable car do not cross (the line never goes through a building). */
export function transitFreeLots(city: City): readonly Lot[] {
  const cached = freeLotsCache.get(city);
  if (cached) return cached;
  const corridors = transitCorridors(city);
  const free = corridors.length === 0 ? city.lots : city.lots.filter((lot) => !lotOnCorridor(lot, corridors));
  freeLotsCache.set(city, free);
  return free;
}
