/**
 * Transit of a city (pure): two elevated metro lines crossing at the middle of the town (A along x, B along z, B lower
 * so A passes over it), each with stations in the middle of a block and trains that stop at every station and shuttle
 * back and forth; and a cable car (téléphérique) on pylons across the roofs, two cabins passing in the middle.
 * Everything is a pure function of the city and the time, so a seek gives the same picture.
 */
import { streetGrid, type City } from './city';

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
export const METRO_HALF_WIDTH = 0.075;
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
export function shuttle(stops: readonly number[], speed: number, dwell: number, t: number, phase = 0): { u: number; dir: 1 | -1; moving: boolean } {
  if (stops.length < 2) return { u: stops[0] ?? 0, dir: 1, moving: false };
  const order = [...stops.keys(), ...[...stops.keys()].slice(1, -1).reverse()]; // 0 1 2 3 2 1
  const legs = order.map((from, i) => {
    const to = order[(i + 1) % order.length]!;
    const a = stops[from]!;
    const b = stops[to]!;
    return { a, b, travel: Math.abs(b - a) / speed };
  });
  const cycle = legs.reduce((sum, l) => sum + l.travel + dwell, 0);
  let clock = (((t + phase * cycle) % cycle) + cycle) % cycle;
  for (const leg of legs) {
    if (clock < dwell) return { u: leg.a, dir: leg.b >= leg.a ? 1 : -1, moving: false };
    clock -= dwell;
    if (clock < leg.travel) {
      const f = clock / leg.travel;
      const eased = f * f * (3 - 2 * f);
      return { u: leg.a + (leg.b - leg.a) * eased, dir: leg.b >= leg.a ? 1 : -1, moving: true };
    }
    clock -= leg.travel;
  }
  return { u: legs[0]!.a, dir: 1, moving: false };
}

/** The train of a line at `t`: its head position along the line and its direction. Two trains per line, half a cycle apart. */
export function trainAt(line: RailLine, index: number, t: number): { u: number; dir: 1 | -1; moving: boolean } {
  return shuttle(line.stations, METRO_SPEED, METRO_DWELL, t, index * 0.5 + (line.id === 'B' ? 0.17 : line.id === 'C' ? 0.31 : 0));
}

// ---- cable car -------------------------------------------------------------------------------------------------

export interface CableCar {
  /** Pylon feet (plate x, z), from the lower station to the upper one. */
  readonly pylons: readonly (readonly [number, number])[];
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
  const arc = [0];
  for (let i = 1; i < pylons.length; i += 1) arc.push(arc[i - 1]! + Math.hypot(pylons[i]![0] - pylons[i - 1]![0], pylons[i]![1] - pylons[i - 1]![1]));
  return { pylons, height: CABLE_HEIGHT * city.transitScale, sag: 0.1, arc, length: arc[arc.length - 1]! };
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
