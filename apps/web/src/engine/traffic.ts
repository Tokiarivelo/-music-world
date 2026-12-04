/**
 * Street traffic (I41): cars and bicycles of a city drive on its street grid, as on real roads.
 *
 *  - Every vehicle follows a closed route round a rectangle of blocks, on the right-hand lane, turning right at the
 *    corners (rounded), so it never leaves the streets and never crosses the opposite lane.
 *  - Every crossing has traffic lights (`signalColor`: green, yellow, red, one street after the other). A vehicle stops
 *    at the stop line on red and on yellow when it can still stop, and goes on at green.
 *  - A vehicle keeps its distance to the one ahead and brakes smoothly (no overlap, no jump).
 *
 * The world is a pure function of `(plan, t)`: the whole song is simulated once per plan in fixed steps (a table of
 * poses) and every query reads it, so a seek lands exactly where playing would have been.
 */
import { bridgeDeckY, CITY_FOOTPRINT, cityFront, cityOf, inLake, signalColor, signalPhase, streetGrid, type City } from './city';
import { hashSeed, mulberry32, uniform } from './prng';
import { pathCrossings, type PathCrossing } from './road-paths';
import type { Pose } from './motion';
import type { SpawnPlan } from './spawn-plan';

type VehicleKind = 'car' | 'bicycle';
export const STREET_VEHICLES: ReadonlySet<string> = new Set(['car', 'bicycle']);

/** Lane centre from the street axis, as a share of the street's half width (0.07 on the small streets). */
const LANE_SHARE = 0.07 / 0.15;
const TURN_RADIUS = 0.1;
const DT = 0.1;
const STEP = 0.02; // spacing of the route samples
/** Stop line: this far from the crossing centre (the street's half width plus a margin). */
const stopBefore = (city: City, axis: 0 | 1): number => (axis === 0 ? city.avenueHalf : city.streetHalf) + 0.05; // an edge along x crosses the avenues, along z the cross streets
const BRAKE = 1.1; // comfortable deceleration, plate m/s²
const ACCEL = 0.7;
const MIN_GAP = 0.05;
const LOOK_AHEAD = 0.9;
/** Most cars of a town: fewer, spread out, so the street flows instead of forming convoys behind a slow leader or a red light. */
const TRAFFIC_MAX_GRID = 28;
const TRAFFIC_MAX_FREE = 22;
/** Cruise speed of every car is within this share of the same value, so a faster car does not catch up with a slower one. */
const SPEED_SPREAD = 0.1;
/** A start spot keeps this far (plate metres) from the others. */
const START_SPACING = 0.9;

const SPEED: Readonly<Record<VehicleKind, number>> = { car: 0.62, bicycle: 0.3 };
const LENGTH: Readonly<Record<VehicleKind, number>> = { car: CITY_FOOTPRINT.car!, bicycle: CITY_FOOTPRINT.bicycle! };

interface Stop {
  /** Arc length of the stop line on the route. */
  readonly s: number;
  readonly axis: 0 | 1;
  readonly phase: number;
}

interface Route {
  readonly length: number;
  readonly x: Float64Array;
  readonly z: Float64Array;
  readonly stops: readonly Stop[];
  /** Distance of the farthest corner from the centre: the vehicle is shown once the city has reached it. */
  readonly reach: number;
}

interface Table {
  readonly steps: number;
  readonly x: Float32Array[];
  readonly z: Float32Array[];
  readonly yaw: Float32Array[];
}

export interface StreetTraffic {
  readonly caps: Readonly<Record<VehicleKind, number>>;
  /** Pose of the vehicle in slot `slot` of its kind at `t`; `null` while the city has not reached its route. */
  poseAt(kind: VehicleKind, slot: number, t: number): Pose | null;
}

interface Grid {
  /** Avenues (streets along z) at these x, and cross streets (along x) at these z. */
  readonly xs: readonly number[];
  readonly zs: readonly number[];
}

function routeOf(city: City, i0: number, j0: number, i1: number, j1: number, grid: Grid, lane: number): Route {
  const { xs: gx, zs: gz } = grid;
  const cx0 = gx[i0]!;
  const cx1 = gx[i1]!;
  const cz0 = gz[j0]!;
  const cz1 = gz[j1]!;
  const x0 = cx0 + lane;
  const x1 = cx1 - lane;
  const z0 = cz0 + lane;
  const z1 = cz1 - lane;
  const R = Math.min(TURN_RADIUS, (x1 - x0) / 4, (z1 - z0) / 4);
  const xs: number[] = [];
  const zs: number[] = [];
  const stops: Stop[] = [];
  let s = 0;
  const push = (x: number, z: number): void => {
    if (xs.length > 0) s += Math.hypot(x - xs[xs.length - 1]!, z - zs[zs.length - 1]!);
    xs.push(x);
    zs.push(z);
  };
  // Four edges, clockwise (x to the right, z down): along +x on top, +z on the right, -x at the bottom, -z on the left.
  const edges: { ax: number; az: number; bx: number; bz: number; dx: number; dz: number; axis: 0 | 1; cross: number[] }[] = [
    { ax: x0 + R, az: z0, bx: x1 - R, bz: z0, dx: 1, dz: 0, axis: 0, cross: gx.slice(i0 + 1, i1 + 1) },
    { ax: x1, az: z0 + R, bx: x1, bz: z1 - R, dx: 0, dz: 1, axis: 1, cross: gz.slice(j0 + 1, j1 + 1) },
    { ax: x1 - R, az: z1, bx: x0 + R, bz: z1, dx: -1, dz: 0, axis: 0, cross: gx.slice(i0, i1).reverse() },
    { ax: x0, az: z1 - R, bx: x0, bz: z0 + R, dx: 0, dz: -1, axis: 1, cross: gz.slice(j0, j1).reverse() },
  ];
  const rowZ = [cz0, cx1, cz1, cx0]; // the street each edge runs along
  const corners = [
    [x1 - R, z0 + R, -Math.PI / 2],
    [x1 - R, z1 - R, 0],
    [x0 + R, z1 - R, Math.PI / 2],
    [x0 + R, z0 + R, Math.PI],
  ] as const;
  edges.forEach((e, k) => {
    const start = s + (xs.length === 0 ? 0 : Math.hypot(e.ax - xs[xs.length - 1]!, e.az - zs[zs.length - 1]!));
    const len = Math.hypot(e.bx - e.ax, e.bz - e.az);
    const n = Math.max(1, Math.ceil(len / STEP));
    for (let m = 0; m <= n; m += 1) push(e.ax + ((e.bx - e.ax) * m) / n, e.az + ((e.bz - e.az) * m) / n);
    // Stop lines before each crossing of the edge (the last one is the corner crossing, where the vehicle turns).
    for (const c of e.cross) {
      const u = e.dx !== 0 ? (c - e.ax) * e.dx : (c - e.az) * e.dz; // distance along the edge from its start to the crossing
      const sx = e.axis === 0 ? c : rowZ[k]!;
      const sz = e.axis === 0 ? rowZ[k]! : c;
      stops.push({ s: start + u - stopBefore(city, e.axis), axis: e.axis, phase: signalPhase(sx, sz) });
    }
    const [ox, oz, a0] = corners[k]!;
    for (let m = 1; m <= 6; m += 1) {
      const a = a0 + ((Math.PI / 2) * m) / 6;
      push(ox + Math.cos(a) * R, oz + Math.sin(a) * R);
    }
  });
  push(xs[0]!, zs[0]!); // close the loop
  const reach = Math.max(...[cx0, cx1].flatMap((x) => [cz0, cz1].map((z) => Math.hypot(x, z))));
  return { length: s, x: Float64Array.from(xs), z: Float64Array.from(zs), stops: stops.filter((st) => st.s > 0 && st.s < s), reach };
}

function pointAt(route: Route, s: number): { x: number; z: number; yaw: number } {
  const n = route.x.length - 1;
  const total = route.length;
  const u = ((s % total) + total) % total;
  // Samples are not evenly spaced (rounded corners), so search the cumulative length lazily with a guess then a walk.
  const cum = cumulative(route);
  let i = Math.min(n - 1, Math.floor((u / total) * n));
  while (i > 0 && cum[i]! > u) i -= 1;
  while (i < n - 1 && cum[i + 1]! < u) i += 1;
  const a = cum[i]!;
  const b = cum[i + 1]!;
  const f = b > a ? (u - a) / (b - a) : 0;
  const x = route.x[i]! + (route.x[i + 1]! - route.x[i]!) * f;
  const z = route.z[i]! + (route.z[i + 1]! - route.z[i]!) * f;
  return { x, z, yaw: Math.atan2(route.z[i + 1]! - route.z[i]!, route.x[i + 1]! - route.x[i]!) };
}

const cumCache = new WeakMap<Route, Float64Array>();
function cumulative(route: Route): Float64Array {
  let c = cumCache.get(route);
  if (!c) {
    c = new Float64Array(route.x.length);
    for (let i = 1; i < c.length; i += 1) c[i] = c[i - 1]! + Math.hypot(route.x[i]! - route.x[i - 1]!, route.z[i]! - route.z[i - 1]!);
    cumCache.set(route, c);
  }
  return c;
}

interface Spec {
  readonly i0: number;
  readonly j0: number;
  readonly i1: number;
  readonly j1: number;
  readonly reach: number;
}

/** Rectangles of blocks whose four crossings are on dry land, nearest the centre first (routes are built when chosen). */
function candidateSpecs(city: City, grid: Grid, maxBlocks: number): Spec[] {
  const { xs, zs } = grid;
  const out: Spec[] = [];
  const dry = (i: number, j: number): boolean => !inLake(city, xs[i]!, zs[j]!, 0.35) && Math.hypot(xs[i]!, zs[j]!) <= city.limit; // inside the river ring
  for (let i0 = 0; i0 < xs.length - 1; i0 += 1) {
    for (let j0 = 0; j0 < zs.length - 1; j0 += 1) {
      for (let w = 1; w <= maxBlocks && i0 + w < xs.length; w += 1) {
        for (let h = 1; h <= maxBlocks && j0 + h < zs.length; h += 1) {
          if (!dry(i0, j0) || !dry(i0 + w, j0) || !dry(i0, j0 + h) || !dry(i0 + w, j0 + h)) continue;
          const reach = Math.max(...[i0, i0 + w].flatMap((i) => [j0, j0 + h].map((j) => Math.hypot(xs[i]!, zs[j]!))));
          out.push({ i0, j0, i1: i0 + w, j1: j0 + h, reach });
        }
      }
    }
  }
  return out.sort((p, q) => p.reach - q.reach);
}

/** Rough point at fraction `f` of the perimeter of a rectangle of blocks (clockwise from its top-left corner). */
function rectPoint(grid: Grid, sp: Spec, f: number): { x: number; z: number } {
  const x0 = grid.xs[sp.i0]!;
  const x1 = grid.xs[sp.i1]!;
  const z0 = grid.zs[sp.j0]!;
  const z1 = grid.zs[sp.j1]!;
  const w = x1 - x0;
  const h = z1 - z0;
  const d = f * 2 * (w + h);
  if (d < w) return { x: x0 + d, z: z0 };
  if (d < w + h) return { x: x1, z: z0 + (d - w) };
  if (d < 2 * w + h) return { x: x1 - (d - w - h), z: z1 };
  return { x: x0, z: z1 - (d - 2 * w - h) };
}

const LANE_SHARE_FREE_BIKE = 0.5;

/** Margin kept between a stop line and the edge of the road it waits for (plate metres). */
const FREE_STOP_MARGIN = 0.05;

/** Stop lines along a lane polyline `[lo, hi]` (sample range) for the crossings of the roads it meets, one per crossing. */
function freeStops(city: City, xs: readonly number[], zs: readonly number[], cum: readonly number[], lo: number, hi: number, crossings: readonly PathCrossing[], kind: 'ring' | 'spoke', length: number): Stop[] {
  const stops: Stop[] = [];
  for (const c of crossings) {
    let best = lo;
    let bestD = Infinity;
    for (let i = lo; i <= hi; i += 1) {
      const d = Math.hypot(xs[i]! - c.x, zs[i]! - c.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD > 0.3) continue; // this lane does not meet that crossing
    const other = city.paths[kind === 'ring' ? c.spoke : c.ring]!.half;
    const before = (other + FREE_STOP_MARGIN) / Math.max(0.5, c.sin);
    stops.push({ s: (((cum[best]! - before) % length) + length) % length, axis: kind === 'ring' ? 0 : 1, phase: signalPhase(c.x, c.z) });
  }
  return stops;
}

/**
 * Free plans: closed right-hand lanes. A car circles a ring road, or goes out along a spoke on the right-hand lane,
 * turns round at its end and comes back on the other lane. A ring and a spoke meet at a signal (`City.lights`); both
 * wait at a stop line on red, as on the grid, so the rule and the lights are the same thing.
 */
function freeRoutes(city: City): Route[] {
  const crossings = pathCrossings(city.paths);
  const routes: Route[] = [];
  city.paths.forEach((p, pi) => {
    if (p.kind !== 'ring' && p.kind !== 'spoke') return;
    const mine = crossings.filter((c) => (p.kind === 'ring' ? c.ring : c.spoke) === pi);
    const lane = p.half * (p.kind === 'ring' ? 0.45 : 0.55);
    const xs: number[] = [];
    const zs: number[] = [];
    let outEnd = 0;
    let inStart = 0;
    if (p.kind === 'ring') {
      const n = p.pts.length - 1;
      for (let i = 0; i < n; i += 1) {
        const a = p.pts[i]!;
        const b = p.pts[i + 1]!;
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        xs.push(a[0] - ((b[1] - a[1]) / d) * lane);
        zs.push(a[1] + ((b[0] - a[0]) / d) * lane);
      }
      xs.push(xs[0]!);
      zs.push(zs[0]!);
    } else {
      const n = p.pts.length;
      /** Unit heading of the spoke at point k going outward (`dir` 1) or inward (-1). */
      const heading = (k: number, dir: 1 | -1): [number, number] => {
        const i0 = dir === 1 ? Math.min(k, n - 2) : Math.max(k, 1);
        const a = p.pts[dir === 1 ? i0 : i0]!;
        const b = p.pts[dir === 1 ? i0 + 1 : i0 - 1]!;
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
      };
      const lanePoint = (k: number, dir: 1 | -1): void => {
        const [hx, hz] = heading(k, dir);
        xs.push(p.pts[k]![0] - hz * lane); // right of the heading (x right, z down)
        zs.push(p.pts[k]![1] + hx * lane);
      };
      /** A half turn round `centre` from the lane we are on to the other one, bulging toward `(hx, hz)`. */
      const turn = (centre: readonly [number, number], hx: number, hz: number): void => {
        const rx = xs[xs.length - 1]! - centre[0];
        const rz = zs[zs.length - 1]! - centre[1];
        for (let m = 1; m <= 5; m += 1) {
          const ang = (Math.PI * m) / 6;
          xs.push(centre[0] + rx * Math.cos(ang) + hx * lane * Math.sin(ang));
          zs.push(centre[1] + rz * Math.cos(ang) + hz * lane * Math.sin(ang));
        }
      };
      for (let k = 0; k < n; k += 1) lanePoint(k, 1);
      outEnd = xs.length - 1;
      const [ohx, ohz] = heading(n - 1, 1);
      turn(p.pts[n - 1]!, ohx, ohz);
      inStart = xs.length;
      for (let k = n - 1; k >= 0; k -= 1) lanePoint(k, -1);
      const [ihx, ihz] = heading(0, -1);
      turn(p.pts[0]!, ihx, ihz);
      xs.push(xs[0]!);
      zs.push(zs[0]!);
    }
    const cum = [0];
    for (let i = 1; i < xs.length; i += 1) cum.push(cum[i - 1]! + Math.hypot(xs[i]! - xs[i - 1]!, zs[i]! - zs[i - 1]!));
    const length = cum[cum.length - 1]!;
    const stops =
      p.kind === 'ring'
        ? freeStops(city, xs, zs, cum, 0, xs.length - 1, mine, 'ring', length)
        : [...freeStops(city, xs, zs, cum, 0, outEnd, mine, 'spoke', length), ...freeStops(city, xs, zs, cum, inStart, inStart + p.pts.length - 1, mine, 'spoke', length)];
    routes.push({ length, x: Float64Array.from(xs), z: Float64Array.from(zs), stops, reach: Math.max(...xs.map((x, i) => Math.hypot(x, zs[i]!))) });
  });
  return routes.sort((p, q) => p.reach - q.reach);
}

/** The same loop pushed to the kerb (bicycles ride nearer the edge). */
function shifted(route: Route, k: number): Route {
  const n = route.x.length - 1;
  const x = Float64Array.from(route.x);
  const z = Float64Array.from(route.z);
  for (let i = 0; i < n; i += 1) {
    const dx = route.x[i + 1]! - route.x[i]!;
    const dz = route.z[i + 1]! - route.z[i]!;
    const d = Math.hypot(dx, dz) || 1;
    x[i] = route.x[i]! - (dz / d) * 0.03 * k;
    z[i] = route.z[i]! + (dx / d) * 0.03 * k;
  }
  x[n] = x[0]!;
  z[n] = z[0]!;
  return { ...route, x, z };
}

function simulate(city: City, seed: number, durationSec: number): { traffic: Table; caps: Record<VehicleKind, number>; routes: Route[]; kinds: VehicleKind[] } {
  const lines = streetGrid(city);
  const blocks = Math.max((lines.xs.length - 1) * (lines.zs.length - 1), (lines.zs.length - 1) ** 2); // few long blocks hold as many cars as the cross streets say
  const loops = city.free ? freeRoutes(city) : [];
  const loopLength = loops.reduce((sum, r) => sum + r.length, 0);
  const carRoutes = candidateSpecs(city, lines, 2);
  const bikeRoutes = candidateSpecs(city, lines, 1);
  const caps: Record<VehicleKind, number> = city.free
    ? loops.length === 0 ? { car: 0, bicycle: 0 } : { car: Math.max(4, Math.min(TRAFFIC_MAX_FREE, Math.round(loopLength / 5))), bicycle: Math.max(1, Math.min(8, Math.round(loopLength / 14))) }
    : {
        // A town too small for any street block has no road to drive on.
        car: carRoutes.length === 0 ? 0 : Math.max(6, Math.min(TRAFFIC_MAX_GRID, Math.round(blocks / 5))),
        bicycle: bikeRoutes.length === 0 ? 0 : Math.max(2, Math.min(10, Math.round(blocks / 14))),
      };
  const rng = mulberry32(hashSeed(seed, 'traffic'));
  const total = caps.car + caps.bicycle;
  const kinds: VehicleKind[] = [...Array(caps.car).fill('car'), ...Array(caps.bicycle).fill('bicycle')];
  const built = new Map<string, Route>();
  const build = (sp: Spec, lane: number): Route => {
    const key = `${sp.i0},${sp.j0},${sp.i1},${sp.j1},${lane}`;
    let route = built.get(key);
    if (!route) {
      route = routeOf(city, sp.i0, sp.j0, sp.i1, sp.j1, lines, lane);
      built.set(key, route);
    }
    return route;
  };
  const routes: Route[] = [];
  const offsets: number[] = [];
  const spots: { x: number; z: number }[] = [];
  kinds.forEach((kind, slot) => {
    if (city.free) {
      // Free plans: a vehicle circles one of the ring roads, nearest the centre first as the town grows.
      const rank = kind === 'car' ? slot : slot - caps.car;
      const route = loops[Math.min(loops.length - 1, Math.floor(Math.sqrt((rank + 0.5) / (kind === 'car' ? caps.car : caps.bicycle)) * loops.length))]!;
      const f = (rank * 0.618 + (kind === 'car' ? 0 : 0.31)) % 1;
      routes.push(kind === 'car' ? route : shifted(route, LANE_SHARE_FREE_BIKE));
      offsets.push(f * route.length);
      spots.push({ x: 0, z: 0 });
      return;
    }
    const pool = kind === 'car' ? carRoutes : bikeRoutes;
    const rank = kind === 'car' ? slot : slot - caps.car;
    const count = kind === 'car' ? caps.car : caps.bicycle;
    // Slot k is for the k-th note that lands: a route inside the part of the city that has grown by then.
    const share = Math.sqrt((rank + 0.5) / count);
    const upTo = Math.max(1, Math.floor(pool.length * Math.min(1, 0.12 + 0.9 * share)));
    const lane = city.streetHalf * (kind === 'car' ? LANE_SHARE : LANE_SHARE + 0.025 / 0.15);
    let best: { spec: Spec; f: number } | null = null;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const spec = pool[Math.floor(rng() * upTo)]!;
      const f = rng();
      const p = rectPoint(lines, spec, f);
      best = { spec, f };
      if (spots.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > START_SPACING * Math.max(0.5, 1 - attempt / 40))) break; // relax the spacing only if the map is full
    }
    const chosen = best!;
    const route = build(chosen.spec, lane);
    routes.push(route);
    offsets.push(chosen.f * route.length);
    spots.push(rectPoint(lines, chosen.spec, chosen.f));
  });

  const steps = Math.ceil(durationSec / DT) + 1;
  const table: Table = {
    steps,
    x: Array.from({ length: total }, () => new Float32Array(steps + 1)),
    z: Array.from({ length: total }, () => new Float32Array(steps + 1)),
    yaw: Array.from({ length: total }, () => new Float32Array(steps + 1)),
  };
  const s = offsets.slice();
  const v = kinds.map((k) => SPEED[k] * uniform(rng, 1 - SPEED_SPREAD, 1));
  const vmax = kinds.map((k) => SPEED[k] * uniform(rng, 1 - SPEED_SPREAD, 1));
  const px = new Float64Array(total);
  const pz = new Float64Array(total);
  const pyaw = new Float64Array(total);
  const record = (step: number): void => {
    for (let c = 0; c < total; c += 1) {
      const p = pointAt(routes[c]!, s[c]!);
      px[c] = p.x;
      pz[c] = p.z;
      pyaw[c] = p.yaw;
      table.x[c]![step] = p.x;
      table.z[c]![step] = p.z;
      table.yaw[c]![step] = p.yaw;
    }
  };
  record(0);
  for (let step = 0; step < steps; step += 1) {
    const t = step * DT;
    for (let c = 0; c < total; c += 1) {
      const route = routes[c]!;
      let limit = vmax[c]!;
      // Next stop line ahead (cyclic): stop for a red or yellow light that can still be obeyed.
      let best = Infinity;
      let bestStop: Stop | null = null;
      for (const stop of route.stops) {
        let d = stop.s - s[c]! % route.length;
        if (d < -0.02) d += route.length;
        if (d >= -0.02 && d < best) {
          best = d;
          bestStop = stop;
        }
      }
      if (bestStop && best < 1.2) {
        const color = signalColor(bestStop.axis, t, bestStop.phase);
        const stoppable = (v[c]! * v[c]!) / (2 * BRAKE) <= Math.max(0, best) + 0.02;
        if (color === 0 || (color === 1 && stoppable)) {
          if (best > -0.015) limit = Math.min(limit, Math.sqrt(2 * BRAKE * Math.max(0, best - 0.005)));
        }
      }
      // Leader: the closest vehicle ahead in the same direction on the same lane.
      const hx = Math.cos(pyaw[c]!);
      const hz = Math.sin(pyaw[c]!);
      for (let o = 0; o < total; o += 1) {
        if (o === c) continue;
        const dx = px[o]! - px[c]!;
        const dz = pz[o]! - pz[c]!;
        const ahead = dx * hx + dz * hz;
        if (ahead <= 0 || ahead > LOOK_AHEAD) continue;
        if (Math.cos(pyaw[o]! - pyaw[c]!) < 0.5) continue; // an oncoming or crossing vehicle is not a leader (the signals keep crossings apart)
        const side = Math.abs(-dx * hz + dz * hx);
        if (side > 0.09) continue;
        const gap = ahead - ((LENGTH[kinds[c]!] + LENGTH[kinds[o]!]) * city.propScale) / 2 - MIN_GAP;
        limit = Math.min(limit, Math.sqrt(2 * BRAKE * Math.max(0, gap)));
      }
      const target = Math.max(0, limit);
      v[c] = target > v[c]! ? Math.min(target, v[c]! + ACCEL * DT) : Math.max(target, v[c]! - BRAKE * 1.5 * DT);
      s[c] = s[c]! + v[c]! * DT;
    }
    record(step + 1);
  }
  return { traffic: table, caps, routes, kinds };
}

const cache = new WeakMap<object, StreetTraffic>();

/** Traffic of the city of a plan (cached per plan; the whole song is simulated once). */
export function streetTrafficOf(plan: Pick<SpawnPlan, 'seed' | 'template' | 'durationSec'>): StreetTraffic {
  const hit = cache.get(plan);
  if (hit) return hit;
  const city = cityOf(plan.template, plan.seed);
  const sim = simulate(city, plan.seed, Math.max(10, plan.durationSec + 2));
  const base: Record<VehicleKind, number> = { car: 0, bicycle: sim.caps.car };
  const traffic: StreetTraffic = {
    caps: sim.caps,
    poseAt(kind, slot, t) {
      if (sim.caps[kind] === 0) return null;
      const c = base[kind] + (slot % sim.caps[kind]);
      const front = cityFront(city, t, plan.durationSec);
      if (sim.routes[c]!.reach > front + 0.5) return null;
      const f = Math.min(sim.traffic.steps, Math.max(0, t / DT));
      const i = Math.floor(f);
      const k = Math.min(1, f - i);
      const j = Math.min(sim.traffic.steps, i + 1);
      const x = sim.traffic.x[c]![i]! + (sim.traffic.x[c]![j]! - sim.traffic.x[c]![i]!) * k;
      const z = sim.traffic.z[c]![i]! + (sim.traffic.z[c]![j]! - sim.traffic.z[c]![i]!) * k;
      const a = sim.traffic.yaw[c]![i]!;
      let d = sim.traffic.yaw[c]![j]! - a;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const bridge = city.bridges.find((b) => !b.closed && (b.axis === 'x' ? Math.abs(z - b.at) < 0.25 && x > b.from && x < b.to : Math.abs(x - b.at) < 0.25 && z > b.from && z < b.to));
      let y = 0;
      let pitch = 0;
      if (bridge) {
        // the car climbs and descends the arch: its height follows the deck, its nose follows the slope
        const u = bridge.axis === 'x' ? x : z;
        y = bridgeDeckY(bridge, u);
        const du = bridge.axis === 'x' ? sim.traffic.x[c]![j]! - sim.traffic.x[c]![i]! : sim.traffic.z[c]![j]! - sim.traffic.z[c]![i]!;
        const slope = (bridgeDeckY(bridge, u + 0.01) - bridgeDeckY(bridge, u - 0.01)) / 0.02;
        pitch = Math.atan(slope * Math.sign(du));
      }
      return { x, y, z, yaw: a + d * k, pitch, roll: 0 };
    },
  };
  cache.set(plan, traffic);
  return traffic;
}
