/**
 * The zoo layout (pure): the interior of one whole block of a town, laid out from its entrance gate. The estate is cut
 * in a local frame (`lx` along the entrance side, `lz` inward from it) and mapped to the plate by the side of the gate.
 * Four pens (rail fences) each hold one animal, a fountain stands on the plaza behind the gate, benches line the path,
 * and a dry-stone wall closes the estate. All lengths are plate metres.
 */
import type { ZooEstate } from './city';

export type ZooKind = 'zoo_gate' | 'stone_wall' | 'rail_fence' | 'elephant' | 'giraffe' | 'zebra' | 'lion' | 'stone_fountain' | 'park_bench';

export interface ZooItem {
  readonly kind: string;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  /** Uniform scale: the longest horizontal side of the model, in plate metres. */
  readonly size: number;
  /** Continuous motion on the audio clock (funfair rides): turn speed in rad/s about the vertical axis (`'y'`) or the model's horizontal axle (`'z'`, through height `pivot`). */
  readonly spin?: { readonly rate: number; readonly axis: 'y' | 'z'; readonly pivot?: number };
  /** A piece that rides a circle (gondolas): the circle centre in the item's frame, its radius, phase and rate (rad/s). */
  /** A piece that rides a mast (drop tower seats): lowest and highest offset in model units, and the length of one ride in seconds. */
  readonly ride?: { readonly low: number; readonly high: number; readonly period: number };
  readonly orbit?: { readonly cy: number; readonly radius: number; readonly phase: number; readonly rate: number };
}

/** How far inside the estate edge the wall stands, the gate width, one wall piece, one pen side. */
/**
 * Height of a drop tower ride at `t`, as a fraction 0 (bottom) … 1 (top): a slow smooth climb, a pause at the top,
 * a fast fall (accelerating, like gravity), a short rest. Pure, on the audio clock.
 */
export function rideFraction(t: number, period: number): number {
  const u = (((t % period) + period) % period) / period;
  if (u < 0.55) { const v = u / 0.55; return v * v * (3 - 2 * v); }
  if (u < 0.65) return 1;
  if (u < 0.8) { const v = (u - 0.65) / 0.15; return 1 - v * v; }
  return 0;
}

export const ZOO_WALL_INSET = 0.02;
export const ZOO_GATE_SIZE = 0.5;
const WALL_PIECE = 0.4;
const PEN = 0.5;
const ANIMALS: ReadonlyArray<[ZooKind, number]> = [['elephant', 0.36], ['giraffe', 0.3], ['zebra', 0.3], ['lion', 0.27]];

export function zooLayout(zoo: ZooEstate): ZooItem[] {
  const cx = (zoo.x0 + zoo.x1) / 2;
  const cz = (zoo.z0 + zoo.z1) / 2;
  const alongX = zoo.gate >= 2; // the entrance side runs along x for a gate on -z / +z
  const width = alongX ? zoo.x1 - zoo.x0 : zoo.z1 - zoo.z0;
  const depth = alongX ? zoo.z1 - zoo.z0 : zoo.x1 - zoo.x0;
  const map = (lx: number, lz: number): [number, number] => {
    switch (zoo.gate) {
      case 0: return [zoo.x0 + lz, cz + lx];
      case 1: return [zoo.x1 - lz, cz - lx];
      case 2: return [cx - lx, zoo.z0 + lz];
      default: return [cx + lx, zoo.z1 - lz];
    }
  };
  // the world direction of the local +lx axis gives the yaw of an object lying along the side
  const [ax, az] = map(1, 0);
  const [bx, bz] = map(0, 0);
  const base = Math.atan2(-(az - bz), ax - bx);
  const out: ZooItem[] = [];
  const put = (kind: ZooKind, lx: number, lz: number, turn: number, size: number): void => {
    const [x, z] = map(lx, lz);
    out.push({ kind, x, z, yaw: base + turn, size });
  };
  const hw = width / 2 - ZOO_WALL_INSET;
  const wall = (from: number, to: number, fixed: number, vertical: boolean): void => {
    const n = Math.max(1, Math.round((to - from) / WALL_PIECE));
    for (let i = 0; i < n; i += 1) {
      const mid = from + ((to - from) * (i + 0.5)) / n;
      const len = (to - from) / n;
      if (vertical) put('stone_wall', fixed, mid, Math.PI / 2, len);
      else put('stone_wall', mid, fixed, 0, len);
    }
  };
  const gateHalf = ZOO_GATE_SIZE / 2;
  wall(-hw, -gateHalf, ZOO_WALL_INSET, false); // the entrance side, either side of the gate
  wall(gateHalf, hw, ZOO_WALL_INSET, false);
  wall(ZOO_WALL_INSET, depth - ZOO_WALL_INSET, -hw, true); // the two sides
  wall(ZOO_WALL_INSET, depth - ZOO_WALL_INSET, hw, true);
  wall(-hw, hw, depth - ZOO_WALL_INSET, false); // the far side
  put('zoo_gate', 0, ZOO_WALL_INSET, 0, ZOO_GATE_SIZE);
  put('stone_fountain', 0, 0.3, 0, 0.3);
  put('park_bench', -0.2, 0.32, Math.PI / 2, 0.16);
  put('park_bench', 0.2, 0.32, -Math.PI / 2, 0.16);
  // four pens, two rows of two, one animal in each; a path runs between them
  const rowZ = [0.8, 0.8 + PEN + 0.03];
  const colX = [-(PEN / 2 + 0.17), PEN / 2 + 0.17];
  let n = 0;
  for (const lz of rowZ) {
    for (const lx of colX) {
      const half = PEN / 2;
      put('rail_fence', lx, lz - half, 0, PEN);
      put('rail_fence', lx, lz + half, 0, PEN);
      put('rail_fence', lx - half, lz, Math.PI / 2, PEN);
      put('rail_fence', lx + half, lz, Math.PI / 2, PEN);
      const [kind, size] = ANIMALS[n % ANIMALS.length]!;
      put(kind, lx, lz, (n % 2 === 0 ? 0.4 : -0.5) + n * 0.7, size);
      n += 1;
    }
  }
  return out;
}

/** A note as the zoo reads it: when it lands and which instrument played it. */
export interface ZooNote {
  readonly landAt: number;
  readonly stem: string | null;
}

/** When a zoo item appears, and (for an animal) the landing times of the notes of its own instrument it hops to. */
export interface ZooTiming {
  readonly at: number;
  readonly hops: readonly number[];
}

/** Which instrument each animal answers to: the elephant to the bass, the giraffe to the voice, the zebra to the melody, the lion to the drums. */
export const ZOO_ANIMAL_STEM: Readonly<Record<string, string>> = { elephant: 'bass', giraffe: 'vocals', zebra: 'other', lion: 'drums' };
/** Seconds an item takes to grow in, how long and how high an animal hops on a note. */
export const ZOO_GROW_SEC = 0.8;
export const ZOO_HOP_SEC = 0.3;
export const ZOO_HOP_HEIGHT = 0.06;

/**
 * The zoo is built by the music: the gate on the first note, then a wall, pen, bench or fountain piece on every other
 * note; each animal arrives on a note of its own instrument once the song is a third to two thirds through its notes,
 * and then hops on every note of that instrument. Pure in the items and the notes.
 */
export function zooSchedule(items: readonly ZooItem[], notes: readonly ZooNote[]): ZooTiming[] {
  const sorted = [...notes].sort((a, b) => a.landAt - b.landAt);
  const n = sorted.length;
  if (n === 0) return items.map(() => ({ at: 0, hops: [] }));
  const at = (i: number): number => sorted[Math.min(n - 1, Math.max(0, i))]!.landAt;
  const order = items.map((it, i) => i).filter((i) => !(items[i]!.kind in ZOO_ANIMAL_STEM)).sort((p, q) => (items[p]!.kind === 'zoo_gate' ? -1 : 0) - (items[q]!.kind === 'zoo_gate' ? -1 : 0) || p - q);
  const timing: ZooTiming[] = items.map(() => ({ at: 0, hops: [] }));
  order.forEach((idx, rank) => {
    timing[idx] = { at: at(rank * 2), hops: [] };
  });
  let a = 0;
  items.forEach((it, idx) => {
    const stem = ZOO_ANIMAL_STEM[it.kind];
    if (!stem) return;
    const earliest = at(Math.floor(n * (0.3 + 0.12 * a)));
    a += 1;
    const own = sorted.filter((note) => note.stem === stem).map((note) => note.landAt);
    const arrives = own.find((landAt) => landAt >= earliest) ?? earliest;
    timing[idx] = { at: arrives, hops: own.filter((landAt) => landAt >= arrives) };
  });
  return timing;
}

/** Growth (0 to 1) and lift (plate metres) of a zoo item at time `t`. */
export function zooPose(timing: ZooTiming, t: number): { grow: number; lift: number } {
  const u = (t - timing.at) / ZOO_GROW_SEC;
  const grow = u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  if (grow < 1 || timing.hops.length === 0) return { grow, lift: 0 };
  // the last note of its instrument that has landed, by binary search
  let lo = 0;
  let hi = timing.hops.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (timing.hops[mid]! <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (found < 0) return { grow, lift: 0 };
  const dt = t - timing.hops[found]!;
  return { grow, lift: dt < ZOO_HOP_SEC ? Math.sin((Math.PI * dt) / ZOO_HOP_SEC) * ZOO_HOP_HEIGHT : 0 };
}
