/**
 * Geometry of the transit (`engine/transit.ts`): the elevated metro viaducts with their pillars and stations, the cable
 * car pylons, cables and stations (one merged static geometry), and the rolling stock: a three-car metro train per line
 * and a gondola cabin. Trains and cabins are built around their own origin and moved by the view.
 */
import { BufferGeometry, Color } from 'three';
import { CABIN_DROP, CAR_LENGTH, LOOP_HALF_WIDTH, METRO_HALF_WIDTH, TRACK_OFFSET, STATION_LENGTH, TRAIN_CARS, cablePoint, loopFrame, loopVertex, type CableCar, type LoopLine, type RailLine } from '@/engine/transit';
import { DEFAULT_RAIL, type RailSpec } from '@/engine/city';
import { Builder, pyramid, ribbon, slab } from './ground-builder';

const shade = (c: Color, k: number): Color => c.clone().multiplyScalar(k);

const CONCRETE = new Color('#b9bbc2');
const CONCRETE_DARK = new Color('#7d8088');
const RAIL = new Color('#4a4d55');
const ROOF = new Color('#d8d4c8');
const GLASS = new Color('#3b5266');
export const LINE_COLOR: Readonly<Record<'A' | 'B' | 'C', Color>> = { A: new Color('#d94b3a'), B: new Color('#2f9d63'), C: new Color('#3b74d6') };
const WHITE = new Color('#f1f1ee');
const STRIPE = new Color('#8c8c8c');
const PYLON = new Color('#d9d4c4');
const ROPE = new Color('#3b3d44');
const STATION = new Color('#8a5a3a');
const STATION_ROOF = new Color('#b0432f');
export const CABIN_COLORS: readonly Color[] = [new Color('#d03a2f'), new Color('#f0b429')];
const DECK_THICK = 0.035;
const BALLAST = new Color('#6b665e');
const SLEEPER = new Color('#51473d');
const THIRD_RAIL = new Color('#8a6d3b');
const GIRDER = new Color('#5f636b');
const YELLOW = new Color('#f2c200');
const PAVING = new Color('#a3a5aa');
const BENCH = new Color('#7b5a3a');
const RED_WHITE = [new Color('#d9362b'), new Color('#f1f1ee')] as const;

/** Plate coordinates of a point `u` along a line, `off` across it, at height `y`. */
function onLine(line: RailLine, u: number, off: number): [number, number] {
  return line.axis === 'x' ? [u, line.at + off] : [line.at + off, u];
}

/** Scale of the metro being built (`City.transitScale`): widths across the line and heights grow, lengths along it stay. */
let K = 1;

function box(b: Builder, line: RailLine, u0: number, u1: number, off0: number, off1: number, y0: number, y1: number, c: Color): void {
  const [ax, az] = onLine(line, (u0 + u1) / 2, ((off0 + off1) / 2) * K);
  const hu = (Math.abs(u1 - u0) / 2) * (Math.abs(u1 - u0) < 0.4 ? K : 1);
  const ho = (Math.abs(off1 - off0) / 2) * K;
  slab(b, ax, az, line.axis === 'x' ? hu : ho, line.axis === 'x' ? ho : hu, y0 * K, y1 * K, c);
}

/** Most sleepers one line may place as a recipe (a long line spreads them wider rather than exceed it). */
export const MAX_TIES_PER_LINE = 1500;

/**
 * Where a sleeper recipe stands along a line: the plate position, the height of the rail bed and the instance size
 * (along, up, across; a recipe is normalised to a unit footprint and height 1). Spacing widens past `MAX_TIES_PER_LINE`.
 */
export function tieMatrices(line: RailLine, rail: RailSpec, scale: number): Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> {
  const spacing = Math.max(rail.tieSpacing, (line.to - line.from) / MAX_TIES_PER_LINE);
  const out: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  const along = 0.018;
  const across = 2 * (rail.gauge + 0.015) * scale;
  for (let u = line.from + 0.03; u < line.to - 0.02; u += spacing) {
    const [x, z] = onLine(line, u, 0);
    out.push({ x, y: (line.height + 0.007) * scale, z, sx: line.axis === 'x' ? along : across, sy: 0.004 * scale, sz: line.axis === 'x' ? across : along });
  }
  return out;
}

// ---- loop line (a closed polyline: ribbons instead of axis-aligned boxes) --------------------------------------------

interface LoopSample {
  readonly x: number;
  readonly z: number;
  /** Unit normal times the miter factor: `position + normal * offset` keeps both edges of a bend joined. */
  readonly nx: number;
  readonly nz: number;
}

/** Points along the loop from arc `s0` to `s1` (> s0, may run past the seam): both ends and every vertex between. */
function loopSamples(loop: LoopLine, s0: number, s1: number): LoopSample[] {
  const n = loop.pts.length - 1;
  const stops: Array<{ arc: number; vertex: number }> = [{ arc: s0, vertex: -1 }];
  for (let m = 0; m <= Math.ceil(s1 / loop.length); m += 1) {
    for (let j = 0; j < n; j += 1) {
      const arc = loop.cum[j]! + m * loop.length;
      if (arc > s0 + 1e-9 && arc < s1 - 1e-9) stops.push({ arc, vertex: j });
    }
  }
  stops.sort((a, b) => a.arc - b.arc);
  stops.push({ arc: s1, vertex: -1 });
  return stops.map(({ arc, vertex }) => {
    const f = vertex >= 0 ? { ...loopVertex(loop, vertex) } : { ...loopFrame(loop, arc), miter: 1 };
    return { x: f.x, z: f.z, nx: -Math.sin(f.angle) * f.miter, nz: Math.cos(f.angle) * f.miter };
  });
}

/** A horizontal ribbon along the loop between two offsets, at height `y`. */
function loopTop(b: Builder, pts: readonly LoopSample[], off0: number, off1: number, y: number, c: Color): void {
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]!;
    const e = pts[i]!;
    b.quad([[a.x + a.nx * off0 * K, y * K, a.z + a.nz * off0 * K], [a.x + a.nx * off1 * K, y * K, a.z + a.nz * off1 * K], [e.x + e.nx * off1 * K, y * K, e.z + e.nz * off1 * K], [e.x + e.nx * off0 * K, y * K, e.z + e.nz * off0 * K]], c);
  }
}

/** A vertical wall along the loop at one offset, from `y0` to `y1`. */
function loopSide(b: Builder, pts: readonly LoopSample[], off: number, y0: number, y1: number, c: Color): void {
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]!;
    const e = pts[i]!;
    b.quad([[a.x + a.nx * off * K, y0 * K, a.z + a.nz * off * K], [e.x + e.nx * off * K, y0 * K, e.z + e.nz * off * K], [e.x + e.nx * off * K, y1 * K, e.z + e.nz * off * K], [a.x + a.nx * off * K, y1 * K, a.z + a.nz * off * K]], c);
  }
}

/** A box along the loop: top, underside and both sides. */
function loopBox(b: Builder, loop: LoopLine, s0: number, s1: number, off0: number, off1: number, y0: number, y1: number, c: Color): void {
  const pts = loopSamples(loop, s0, s1);
  loopTop(b, pts, off0, off1, y1, c);
  loopTop(b, pts, off0, off1, y0, c);
  loopSide(b, pts, off0, y0, y1, c);
  loopSide(b, pts, off1, y0, y1, c);
}

/** Sleepers of a loop as instance placements (`yaw` turns them to lie across the track). */
export function loopTieMatrices(loop: LoopLine, rail: RailSpec, scale: number): Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number }> {
  const spacing = Math.max(rail.tieSpacing, loop.length / MAX_TIES_PER_LINE);
  const across = 2 * (rail.gauge + 0.015) * scale;
  const out: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number }> = [];
  for (let s = 0.03; s < loop.length - 0.02; s += spacing) {
    const f = loopFrame(loop, s);
    out.push({ x: f.x, y: (loop.height + 0.007) * scale, z: f.z, sx: 0.018, sy: 0.004 * scale, sz: across, yaw: -f.angle });
  }
  return out;
}

function buildLoop(b: Builder, loop: LoopLine, rail: RailSpec, ties: boolean): void {
  const h = loop.height;
  const all = loopSamples(loop, 0, loop.length);
  const HALF = LOOP_HALF_WIDTH;
  loopBox(b, loop, 0, loop.length, -HALF, HALF, h - DECK_THICK, h, CONCRETE); // the deck
  for (const side of [-1, 1]) {
    loopSide(b, all, side * HALF, h, h + 0.03, CONCRETE_DARK); // outer parapet
    loopSide(b, all, side * (HALF - 0.012), h, h + 0.03, CONCRETE_DARK); // inner parapet
    loopTop(b, all, side * (HALF - 0.012), side * HALF, h + 0.03, CONCRETE_DARK);
    loopTop(b, all, side * rail.gauge - 0.004, side * rail.gauge + 0.004, h + 0.008, RAIL); // the two rails
  }
  loopTop(b, all, -(rail.gauge + 0.02), rail.gauge + 0.02, h + 0.007, BALLAST);
  if (ties) for (let s = 0.03; s < loop.length - 0.02; s += rail.tieSpacing) loopBox(b, loop, s - 0.009, s + 0.009, -(rail.gauge + 0.015), rail.gauge + 0.015, h + 0.007, h + 0.011, SLEEPER);
  for (const off of [-0.035, 0.035]) loopBox(b, loop, 0, loop.length, off - 0.009, off + 0.009, h - DECK_THICK - 0.03, h - DECK_THICK, GIRDER); // girders
  for (const s of loop.pillars) {
    const f = loopFrame(loop, s);
    const nx = -Math.sin(f.angle);
    const nz = Math.cos(f.angle);
    for (const side of [-1, 1]) b.box(f.x + nx * side * 0.1 * K, f.z + nz * side * 0.1 * K, 0.022 * K, 0.022 * K, 0, (h - DECK_THICK) * K, CONCRETE_DARK);
    loopBox(b, loop, s - 0.035, s + 0.035, -0.125, 0.125, h - DECK_THICK - 0.03, h - DECK_THICK, CONCRETE); // the cap beam
  }
  for (const s of loop.stations) {
    const half = (STATION_LENGTH * K) / 2;
    loopBox(b, loop, s - half, s + half, -0.13, 0.13, h - DECK_THICK, h, CONCRETE); // wider platform deck
    loopBox(b, loop, s - half, s + half, -0.13, 0.13, h + 0.14, h + 0.16, LINE_COLOR[loop.id]); // canopy in the colour of the line
    const platform = loopSamples(loop, s - half, s + half);
    loopTop(b, platform, -0.13, 0.13, h + 0.004, PAVING);
    for (const side of [-1, 1]) loopTop(b, platform, side * 0.112 - 0.008, side * 0.112 + 0.008, h + 0.0065, YELLOW); // yellow safety lines
    for (const end of [-1, 1]) {
      const f = loopFrame(loop, s + end * (half - 0.03));
      const nx = -Math.sin(f.angle);
      const nz = Math.cos(f.angle);
      for (const side of [-1, 1]) b.box(f.x + nx * side * 0.12 * K, f.z + nz * side * 0.12 * K, 0.006 * K, 0.006 * K, h * K, (h + 0.14) * K, ROOF); // canopy posts
      for (const side of [-1, 1]) b.box(f.x + nx * side * 0.1 * K, f.z + nz * side * 0.1 * K, 0.022 * K, 0.022 * K, 0, (h - DECK_THICK) * K, CONCRETE_DARK); // station supports
    }
  }
}

/** The metro viaducts and stations, and the cable car pylons, cables and stations: one static geometry. */
export function buildTransitGeometry(lines: readonly RailLine[], car: CableCar | null, scale = 1, rail: RailSpec = DEFAULT_RAIL, ties = true, loops: readonly LoopLine[] = []): BufferGeometry {
  K = scale;
  const b = new Builder({ gain: 1, tint: new Color('#ffffff'), tintAmount: 0 });
  for (const loop of loops) buildLoop(b, loop, rail, ties);
  for (const line of lines) {
    const h = line.height;
    box(b, line, line.from, line.to, -METRO_HALF_WIDTH, METRO_HALF_WIDTH, h - DECK_THICK, h, CONCRETE); // the deck
    for (const side of [-1, 1]) box(b, line, line.from, line.to, side * (METRO_HALF_WIDTH - 0.006) - 0.006, side * (METRO_HALF_WIDTH - 0.006) + 0.006, h, h + 0.03, CONCRETE_DARK); // parapets
    for (const c of [-TRACK_OFFSET, TRACK_OFFSET]) {
      // two tracks, one per direction
      for (const side of [-1, 1]) box(b, line, line.from, line.to, c + side * rail.gauge - 0.004, c + side * rail.gauge + 0.004, h, h + 0.008, RAIL); // the two rails
      box(b, line, line.from, line.to, c - (rail.gauge + 0.02), c + rail.gauge + 0.02, h, h + 0.007, BALLAST); // the ballast bed
      if (ties) for (let u = line.from + 0.03; u < line.to - 0.02; u += rail.tieSpacing) box(b, line, u - 0.009, u + 0.009, c - (rail.gauge + 0.015), c + rail.gauge + 0.015, h + 0.007, h + 0.011, SLEEPER); // sleepers
      const live = c + Math.sign(c) * 0.056; // the live rail, on the outer side of each track
      box(b, line, line.from, line.to, live - 0.004, live + 0.004, h + 0.004, h + 0.012, THIRD_RAIL);
    }
    for (const off of [-0.105, -0.035, 0.035, 0.105]) box(b, line, line.from, line.to, off - 0.009, off + 0.009, h - DECK_THICK - 0.03, h - DECK_THICK, GIRDER); // girders under the deck
    for (let u = line.from + 0.15; u < line.to - 0.1; u += 0.3) {
      for (const side of [-1, 1]) box(b, line, u - 0.008, u + 0.008, side * (METRO_HALF_WIDTH + 0.002) - 0.004, side * (METRO_HALF_WIDTH + 0.002) + 0.004, h - DECK_THICK, h + 0.03, CONCRETE); // pilasters on the parapet
    }
    for (const u of line.pillars) {
      for (const side of [-1, 1]) box(b, line, u - 0.025, u + 0.025, side * 0.17 - 0.022, side * 0.17 + 0.022, 0, h - DECK_THICK, CONCRETE_DARK);
      box(b, line, u - 0.035, u + 0.035, -0.195, 0.195, h - DECK_THICK - 0.03, h - DECK_THICK, CONCRETE); // the cap beam
    }
    for (const u of line.stations) {
      // Side platforms outside the two tracks, at the floor height of the cars (as on a real elevated line).
      const half = (STATION_LENGTH * K) / 2;
      const P0 = 0.115; // platform edge, just past the side of the train
      const P1 = 0.215; // back of the platform
      const top = h + 0.032;
      for (const end of [-1, 1]) for (const side of [-1, 1]) box(b, line, u + end * (half - 0.05) - 0.025, u + end * (half - 0.05) + 0.025, side * 0.17 - 0.022, side * 0.17 + 0.022, 0, h - DECK_THICK, CONCRETE_DARK); // station supports
      box(b, line, u - half, u + half, -P1, P1, h - DECK_THICK, h, CONCRETE); // wider station deck
      box(b, line, u - half, u + half, -P1, P1, h + 0.17, h + 0.19, LINE_COLOR[line.id]); // canopy in the colour of the line
      for (const side of [-1, 1]) {
        box(b, line, u - half, u + half, side * P0, side * P1, h, top, PAVING); // the platform
        box(b, line, u - half, u + half, side * (P0 + 0.004) - 0.008, side * (P0 + 0.004) + 0.008, top, top + 0.0025, YELLOW); // the yellow safety line at the edge
        for (const end of [-1, 1]) box(b, line, u + end * (half - 0.03) - 0.006, u + end * (half - 0.03) + 0.006, side * 0.205 - 0.006, side * 0.205 + 0.006, top, h + 0.17, ROOF); // canopy posts
        box(b, line, u - 0.25, u + 0.25, side * 0.213 - 0.004, side * 0.213 + 0.004, top, top + 0.05, GLASS); // a screen at the back of the platform
        for (const dir of [-1, 1]) box(b, line, u + dir * 0.18 - 0.05, u + dir * 0.18 + 0.05, side * 0.19 - 0.016, side * 0.19 + 0.016, top, top + 0.022, BENCH); // benches
        box(b, line, u - 0.12, u + 0.12, side * 0.2 - 0.004, side * 0.2 + 0.004, h + 0.148, h + 0.17, shade(LINE_COLOR[line.id], 0.85)); // the station name board
      }
    }
  }
  if (car) {
    const H = car.height; // already scaled by the city
    car.feet.forEach(([x, z], k) => {
      const end = k === 0 || k === car.feet.length - 1;
      const [rx, rz] = car.pylons[k]!; // where the rope rests, beside the tower
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) ribbon(b, [x + dx * 0.055 * K, 0, z + dz * 0.055 * K], [x + dx * 0.012 * K, H, z + dz * 0.012 * K], 0.012 * K, PYLON); // four slanted legs
      const radius = (f: number): number => (0.055 - 0.043 * f) * K;
      const levels = [0, 0.2, 0.4, 0.6, 0.8, 1];
      levels.slice(1, -1).forEach((f) => slab(b, x, z, radius(f), radius(f), H * f, H * f + 0.008, PYLON)); // ring braces
      levels.slice(0, -1).forEach((f0, n) => {
        const f1 = levels[n + 1]!;
        const flip = n % 2 === 0 ? 1 : -1;
        // diagonal bracing on all four faces, alternating, as on a steel lattice tower
        ribbon(b, [x - flip * radius(f0), H * f0, z - radius(f0)], [x + flip * radius(f1), H * f1, z - radius(f1)], 0.006, PYLON);
        ribbon(b, [x - flip * radius(f0), H * f0, z + radius(f0)], [x + flip * radius(f1), H * f1, z + radius(f1)], 0.006, PYLON);
        ribbon(b, [x - radius(f0), H * f0, z - flip * radius(f0)], [x - radius(f1), H * f1, z + flip * radius(f1)], 0.006, PYLON);
        ribbon(b, [x + radius(f0), H * f0, z - flip * radius(f0)], [x + radius(f1), H * f1, z + flip * radius(f1)], 0.006, PYLON);
      });
      for (let n = 0; n < 4; n += 1) slab(b, x, z, 0.02, 0.02, H - 0.05 + n * 0.012, H - 0.05 + n * 0.012 + 0.012, RED_WHITE[n % 2]!); // aviation-warning bands under the head
      ribbon(b, [x, H + 0.01 * K, z], [rx + (rx - x) * 0.25, H + 0.01 * K, rz + (rz - z) * 0.25], 0.012 * K, PYLON); // the cross arm out over the rope
      ribbon(b, [x, H - 0.06 * K, z], [rx, H + 0.005 * K, rz], 0.008 * K, PYLON); // its strut
      slab(b, rx, rz, 0.03 * K, 0.03 * K, H - 0.004, H + 0.012 * K, ROPE); // the saddle with the cable wheels
      if (end) {
        slab(b, x + 0.2, z, 0.15, 0.12, 0, 0.12, STATION); // a station at each end of the line
        pyramid(b, x + 0.2, z, 0.17, 0.14, 0.12, 0.22, STATION_ROOF);
      }
    });
    for (const side of [-1, 1]) {
      let prev: [number, number, number] | null = null;
      for (let s = 0; s <= car.length; s += 0.18) {
        const p = cablePoint(car, s);
        const next: [number, number, number] = [p.x + side * 0.035, p.y, p.z];
        if (prev) ribbon(b, prev, next, 0.006, ROPE);
        prev = next;
      }
    }
  }
  K = 1;
  return b.geometry();
}

/** One metro train (three cars with windows), centred on its origin, head toward +x, floor at y = 0. White and grey: the instance colour paints it in the colour of its line. */
export function buildTrainGeometry(): BufferGeometry {
  const b = new Builder({ gain: 1, tint: new Color('#ffffff'), tintAmount: 0 });
  const total = TRAIN_CARS * CAR_LENGTH;
  for (let k = 0; k < TRAIN_CARS; k += 1) {
    const cx = -total / 2 + (k + 0.5) * CAR_LENGTH;
    slab(b, cx, 0, CAR_LENGTH / 2 - 0.006, 0.058, 0.012, 0.1, WHITE); // body
    slab(b, cx, 0, CAR_LENGTH / 2 - 0.006, 0.0585, 0.06, 0.075, STRIPE); // the line stripe (darker than the body)
    slab(b, cx, 0, CAR_LENGTH / 2 - 0.03, 0.0592, 0.078, 0.094, GLASS); // window band
    slab(b, cx, 0, CAR_LENGTH / 2 - 0.006, 0.05, 0.1, 0.108, ROOF); // roof
    slab(b, cx, 0, CAR_LENGTH / 2 - 0.012, 0.05, 0.0, 0.012, RAIL); // bogies
  }
  // the nose: a darker, slightly lower block at the head, so the direction reads
  slab(b, total / 2 + 0.012, 0, 0.012, 0.05, 0.02, 0.09, GLASS);
  return b.geometry();
}

/** A cable car cabin hanging from its cable: the origin is the point on the cable. */
export function buildCabinGeometry(): BufferGeometry {
  const b = new Builder({ gain: 1, tint: new Color('#ffffff'), tintAmount: 0 });
  const colour = WHITE; // painted by the instance colour
  ribbon(b, [0, -CABIN_DROP + 0.002, 0], [0, 0, 0], 0.01, ROPE); // the hanger arm
  slab(b, 0, 0, 0.012, 0.045, -CABIN_DROP - 0.006, -CABIN_DROP + 0.01, ROPE); // the grip bar
  slab(b, 0, 0, 0.05, 0.045, -CABIN_DROP - 0.085, -CABIN_DROP - 0.006, colour); // the body
  slab(b, 0, 0, 0.051, 0.046, -CABIN_DROP - 0.066, -CABIN_DROP - 0.03, GLASS); // windows all round
  pyramid(b, 0, 0, 0.055, 0.05, -CABIN_DROP - 0.006, -CABIN_DROP + 0.016, ROOF); // a shallow roof
  return b.geometry();
}
