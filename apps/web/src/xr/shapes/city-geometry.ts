/**
 * Ground of the city (I39): sidewalks and yards of every block, parks, the street grid with dashed centre lines and
 * zebra crossings, lake shores, and bridges where a street crosses a lake. One merged BufferGeometry with vertex colors
 * (one draw call); the lake water is a second geometry so it can shimmer. Built from the same `City` the placement
 * uses, so every house stands on its lot and no street crosses a house.
 */
import { BufferGeometry, Color } from 'three';
import { BEACH_WIDTH, inLake, streetGrid, type City, type Lake } from '@/engine/city';

const Y_BLOCK = 0.004;
const Y_YARD = 0.006;
const Y_STREET = 0.009;
const Y_MARK = 0.0115;
const Y_WATER = 0.007;
const DECK_THICK = 0.03;
const PARAPET = 0.05;
const SIDEWALK_COLOR = new Color('#a9a79f');
const YARD_COLOR = new Color('#7f9a63');
const PARK_COLOR = new Color('#4f9d3f');
const ASPHALT = new Color('#43454e');
const DIRT = new Color('#9a8460');
const DASH = new Color('#e8e4d0');
const ZEBRA = new Color('#ecebe4');
const SAND = new Color('#d9c48e');
const CONCRETE = new Color('#b4b6bd');
const CONCRETE_DARK = new Color('#6c6f78');
const WATER_SHORE = new Color('#5fc7d6');
const WATER_DEEP = new Color('#1f6fa8');

export { Builder, DAY_TONE, type CityTone } from './ground-builder';
import { Builder, DAY_TONE, pyramid, type CityTone } from './ground-builder';
import { buildFarmland, hasFarmland } from './farm-geometry';
import type { LoopLine, RailLine } from '@/engine/transit';
import { buildPlanGeometry } from './wall-geometry';

/** The parts of the line `[-half, half]` that are not inside a bridge. */
function dryParts(city: City, axis: 'x' | 'z', at: number): [number, number][] {
  const bridges = city.bridges.filter((b) => b.axis === axis && b.at === at).sort((p, q) => p.from - q.from);
  const parts: [number, number][] = [];
  let cursor = -city.half;
  for (const b of bridges) {
    if (b.from > cursor) parts.push([cursor, b.from]);
    cursor = Math.max(cursor, b.to);
  }
  if (cursor < city.half) parts.push([cursor, city.half]);
  return parts;
}

function along(axis: 'x' | 'z', at: number, u0: number, u1: number, w: number): [number, number, number, number] {
  return axis === 'x' ? [u0, at - w, u1, at + w] : [at - w, u0, at + w, u1];
}

/**
 * The land of a free plan: it has no blocks, so without this the sea shows between its roads. A grass disc out to the
 * farmland (or to the river bank when the plan leaves none), under the roads and the plinth.
 */
function groundDisc(b: Builder, city: City): void {
  const r = hasFarmland(city) ? city.built + 0.35 : city.limit;
  const sides = Math.max(48, Math.ceil((2 * Math.PI * r) / 0.4));
  const y = Y_BLOCK - 0.001; // under the verges of the roads (Y_BLOCK)
  const centre = b.vertex(0, y, 0, YARD_COLOR);
  const ring = Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return b.vertex(Math.cos(a) * r, y, Math.sin(a) * r, YARD_COLOR);
  });
  for (let i = 0; i < sides; i += 1) {
    const n = (i + 1) % sides;
    b.indices.push(centre, ring[n]!, ring[i]!, centre, ring[i]!, ring[n]!);
  }
}

/** The free roads (rings, spokes, lanes, a spiral) as ribbons: a pale verge under the carriageway, which is dirt on a lane. */
function drawPaths(b: Builder, city: City): void {
  for (const path of city.paths) {
    const road = path.kind === 'lane' ? DIRT : ASPHALT;
    for (const [grow, y, colour] of [[0.05, Y_BLOCK, SIDEWALK_COLOR], [0, Y_STREET, road]] as const) {
      const w = path.half + grow;
      for (let i = 1; i < path.pts.length; i += 1) {
        const [ax, az] = path.pts[i - 1]!;
        const [bx, bz] = path.pts[i]!;
        const len = Math.hypot(bx - ax, bz - az) || 1;
        const ux = ((bx - ax) / len) * 0.04;
        const uz = ((bz - az) / len) * 0.04;
        const nx = (-(bz - az) / len) * w;
        const nz = ((bx - ax) / len) * w;
        const p = [[ax - ux + nx, az - uz + nz], [ax - ux - nx, az - uz - nz], [bx + ux - nx, bz + uz - nz], [bx + ux + nx, bz + uz + nz]] as const;
        b.quad([[p[0][0], y, p[0][1]], [p[1][0], y, p[1][1]], [p[2][0], y, p[2][1]], [p[3][0], y, p[3][1]]], colour);
      }
    }
  }
}

export function buildCityGeometry(city: City, tone: CityTone = DAY_TONE, metro: readonly RailLine[] = [], loops: readonly LoopLine[] = []): BufferGeometry {
  const b = new Builder(tone);
  const STREET_HALF = city.streetHalf;
  const SIDEWALK = city.sidewalk;
  const AVENUE_HALF = city.avenueHalf; // the streets along z
  for (const block of city.free ? [] : city.blocks) {
    const x0 = block.x0 + AVENUE_HALF;
    const x1 = block.x1 - AVENUE_HALF;
    const z0 = block.z0 + STREET_HALF;
    const z1 = block.z1 - STREET_HALF;
    b.rect(x0, z0, x1, z1, Y_BLOCK, SIDEWALK_COLOR);
    b.rect(x0 + SIDEWALK, z0 + SIDEWALK, x1 - SIDEWALK, z1 - SIDEWALK, Y_YARD, block.park ? PARK_COLOR : YARD_COLOR);
  }
  if (city.free) groundDisc(b, city);
  drawPaths(b, city);
  for (const street of city.streets) {
    const half = street.axis === 'x' ? STREET_HALF : AVENUE_HALF;
    const wide = half / 0.15; // 1 on the small streets, 6 on New York's
    for (const [u0, u1] of dryParts(city, street.axis, street.at)) {
      const [ax, az, bx, bz] = along(street.axis, street.at, u0, u1, half);
      b.rect(ax, az, bx, bz, Y_STREET, ASPHALT);
      for (let u = u0 + 0.1; u < u1 - 0.2; u += 0.3) {
        const [dx0, dz0, dx1, dz1] = along(street.axis, street.at, u, u + 0.14, 0.008 * Math.sqrt(wide)); // the centre line of a wide street is a little bolder
        b.rect(dx0, dz0, dx1, dz1, Y_MARK, DASH);
      }
      if (wide > 2) {
        // Lane lines of a wide street: one each side of the centre line, and the edge lines at the kerbs.
        for (const o of [-half * 0.5, half * 0.5]) {
          for (let u = u0 + 0.1; u < u1 - 0.2; u += 0.3) {
            const [dx0, dz0, dx1, dz1] = along(street.axis, street.at + o, u, u + 0.14, 0.006);
            b.rect(dx0, dz0, dx1, dz1, Y_MARK, DASH);
          }
        }
      }
    }
  }
  // Zebra crossings on the four arms of every crossing that is on dry land.
  const { xs, zs } = streetGrid(city);
  for (const sx of xs) {
    for (const sz of zs) {
      if (inLake(city, sx, sz, 0.35) || Math.hypot(sx, sz) > city.limit) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const reach = (dx !== 0 ? AVENUE_HALF : STREET_HALF) + 0.1; // the arm starts at the kerb of the street it leaves
        const across = dx !== 0 ? STREET_HALF : AVENUE_HALF; // and runs across the street it lies on
        const stripes = Math.max(2, Math.round(across / 0.055 - 0.5)); // stripes either side of the centre: 2 on the small streets, more on wide ones
        for (let k = -stripes; k <= stripes; k += 1) {
          const cx = sx + dx * reach + (dz !== 0 ? k * 0.055 : 0);
          const cz = sz + dz * reach + (dx !== 0 ? k * 0.055 : 0);
          b.rect(cx - (dx !== 0 ? 0.035 : 0.018), cz - (dz !== 0 ? 0.035 : 0.018), cx + (dx !== 0 ? 0.035 : 0.018), cz + (dz !== 0 ? 0.035 : 0.018), Y_MARK, ZEBRA);
        }
      }
    }
  }
  for (const lake of city.lakes) shore(b, lake);
  if (city.river) riverBanks(b, city);
  if (city.river) beachDecor(b, city);
  buildFarmland(b, city);
  buildPlanGeometry(b, city, metro, loops);
  return b.geometry();
}

const LAKE_SEGMENTS = 40;

function lakePoint(lake: Lake, a: number, scale: number): [number, number] {
  const c = Math.cos(lake.rot);
  const s = Math.sin(lake.rot);
  const lx = Math.cos(a) * (lake.rx * scale);
  const lz = Math.sin(a) * (lake.rz * scale);
  return [lake.cx + lx * c - lz * s, lake.cz + lx * s + lz * c];
}

/** A band of sand round the water. */
function shore(b: Builder, lake: Lake): void {
  for (let i = 0; i < LAKE_SEGMENTS; i += 1) {
    const a0 = (i / LAKE_SEGMENTS) * Math.PI * 2;
    const a1 = ((i + 1) / LAKE_SEGMENTS) * Math.PI * 2;
    const [ix0, iz0] = lakePoint(lake, a0, 0.97);
    const [ix1, iz1] = lakePoint(lake, a1, 0.97);
    const [ox0, oz0] = lakePoint(lake, a0, 1.16);
    const [ox1, oz1] = lakePoint(lake, a1, 1.16);
    const v0 = b.vertex(ix0, Y_YARD + 0.001, iz0, SAND);
    const v1 = b.vertex(ix1, Y_YARD + 0.001, iz1, SAND);
    const v2 = b.vertex(ox1, Y_YARD + 0.001, oz1, SAND);
    const v3 = b.vertex(ox0, Y_YARD + 0.001, oz0, SAND);
    b.indices.push(v0, v1, v2, v0, v2, v3, v0, v2, v1, v0, v3, v2);
  }
}

/** Water of all lakes: a fan per lake, deep blue in the middle and turquoise at the shore. */
export function buildWaterGeometry(city: City, tone: CityTone = DAY_TONE): BufferGeometry {
  const b = new Builder(tone);
  for (const lake of city.lakes) {
    const centre = b.vertex(lake.cx, Y_WATER, lake.cz, WATER_DEEP);
    const ring: number[] = [];
    const mid: number[] = [];
    for (let i = 0; i < LAKE_SEGMENTS; i += 1) {
      const a = (i / LAKE_SEGMENTS) * Math.PI * 2;
      const [mx, mz] = lakePoint(lake, a, 0.6);
      const [x, z] = lakePoint(lake, a, 1);
      mid.push(b.vertex(mx, Y_WATER, mz, WATER_DEEP.clone().lerp(WATER_SHORE, 0.45)));
      ring.push(b.vertex(x, Y_WATER, z, WATER_SHORE));
    }
    for (let i = 0; i < LAKE_SEGMENTS; i += 1) {
      const n = (i + 1) % LAKE_SEGMENTS;
      b.indices.push(centre, mid[n]!, mid[i]!, mid[i]!, mid[n]!, ring[n]!, mid[i]!, ring[n]!, ring[i]!);
    }
  }
  if (city.river) riverWater(b, city);
  return b.geometry();
}

const WET_SAND = new Color('#b9a477');
const SAND_DRY = new Color('#e6d6a0');
const SAND_LIGHT = new Color('#efe2b4');
const BEACH_GRASS = new Color('#8ea35a');
const PARASOL = [new Color('#d9362b'), new Color('#f2c200'), new Color('#2f7dd1'), new Color('#ffffff'), new Color('#1f9d6b'), new Color('#e86aa6')] as const;
const TOWEL = [new Color('#e8503f'), new Color('#3a8fd6'), new Color('#f4d04a'), new Color('#4fc08d')] as const;
const POLE = new Color('#e8e4d6');
const LOUNGER = new Color('#f2efe6');
const DRIFT = new Color('#8b7a60');
const RING_STEP = 0.22;

/** Number of segments round the ring. */
function ringSegments(city: City): number {
  return Math.max(48, Math.ceil((2 * Math.PI * city.river!.radius) / RING_STEP));
}

/** A point of the ring at angle `a`, `d` plate metres from the centre line (negative toward the town). */
function ringPoint(city: City, a: number, d: number): [number, number] {
  const river = city.river!;
  const r = river.radius + river.amp * Math.sin(river.lobes * a + river.phase) + d;
  return [Math.cos(a) * r, Math.sin(a) * r];
}

const SAND_STOPS = ['#9c8a63', '#b9a477', '#d2bf8b', '#e6d6a0', '#efe2b4', '#e2d49f', '#b9b36f', '#8ea35a'].map((c) => new Color(c));
const FOAM = new Color('#f4fbff');
const ROCKS = ['#7d7b76', '#8f8c85', '#6b6a68', '#a09a8f', '#5f5e5c'].map((c) => new Color(c));
const PEBBLE = ['#b8b2a6', '#9d978c', '#cfc8b8', '#847f76'].map((c) => new Color(c));
const TUFT = [new Color('#7fa04d'), new Color('#9ab85a'), new Color('#6c8f45')] as const;
const SHELL = new Color('#f3ebe0');

/**
 * Beaches on both banks: a foam line, then wet sand, sand, pale dry sand, dune grass and grass in bands of varying
 * width, so the edge between them is never a clean line. The beach is `BEACH_WIDTH` wide.
 */
function riverBanks(b: Builder, city: City): void {
  const river = city.river!;
  const n = ringSegments(city);
  const stops = SAND_STOPS.length;
  for (let i = 0; i < n; i += 1) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    // the beach is a little wider or narrower here and there
    const wide = (a: number): number => BEACH_WIDTH * (0.82 + 0.18 * Math.sin(a * 11 + river.phase) + 0.08 * Math.sin(a * 29));
    for (const side of [-1, 1]) {
      let prev0 = river.halfWidth * 0.97;
      let prev1 = prev0;
      for (let band = 0; band < stops; band += 1) {
        const f = (band + 1) / stops;
        const d0 = river.halfWidth + wide(a0) * f * f * 0.5 + wide(a0) * f * 0.5;
        const d1 = river.halfWidth + wide(a1) * f * f * 0.5 + wide(a1) * f * 0.5;
        const y = Y_YARD + 0.0014 + band * 0.0003;
        const p0 = ringPoint(city, a0, side * prev0);
        const p1 = ringPoint(city, a1, side * prev1);
        const q1 = ringPoint(city, a1, side * d1);
        const q0 = ringPoint(city, a0, side * d0);
        const tone = SAND_STOPS[band]!.clone().multiplyScalar(0.94 + 0.1 * ((i * 7 + band * 3) % 5) / 4);
        b.quad([[p0[0], y, p0[1]], [p1[0], y, p1[1]], [q1[0], y, q1[1]], [q0[0], y, q0[1]]], tone);
        prev0 = d0;
        prev1 = d1;
      }
    }
  }
}

/** The water of the ring: turquoise near the banks, deep in the middle. */
function riverWater(b: Builder, city: City): void {
  const river = city.river!;
  const n = ringSegments(city);
  const cols = [WATER_SHORE, WATER_DEEP.clone().lerp(WATER_SHORE, 0.5), WATER_DEEP, WATER_DEEP.clone().lerp(WATER_SHORE, 0.5), WATER_SHORE];
  for (let i = 0; i < n; i += 1) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    for (let k = 0; k < 4; k += 1) {
      const d0 = river.halfWidth * (-1 + k * 0.5);
      const d1 = river.halfWidth * (-1 + (k + 1) * 0.5);
      const p0 = ringPoint(city, a0, d0);
      const p1 = ringPoint(city, a1, d0);
      const q1 = ringPoint(city, a1, d1);
      const q0 = ringPoint(city, a0, d1);
      const v = [b.vertex(p0[0], Y_WATER, p0[1], cols[k]!), b.vertex(p1[0], Y_WATER, p1[1], cols[k]!), b.vertex(q1[0], Y_WATER, q1[1], cols[k + 1]!), b.vertex(q0[0], Y_WATER, q0[1], cols[k + 1]!)] as const;
      b.indices.push(v[0], v[1], v[2], v[0], v[2], v[3], v[0], v[2], v[1], v[0], v[3], v[2]);
    }
    {
      for (const side of [-1, 1]) {
        const f0 = ringPoint(city, a0, side * river.halfWidth * 0.99);
        const f1 = ringPoint(city, a1, side * river.halfWidth * 0.99);
        const g0 = ringPoint(city, a0, side * river.halfWidth * (0.955 + 0.02 * Math.sin(a0 * 160)));
        const g1 = ringPoint(city, a1, side * river.halfWidth * (0.955 + 0.02 * Math.sin(a1 * 160)));
        const y = Y_WATER + 0.002;
        b.quad([[f0[0], y, f0[1]], [f1[0], y, f1[1]], [g1[0], y, g1[1]], [g0[0], y, g0[1]]], FOAM);
      }
    }
  }
}

/** A rough rock: a jittered ring of vertices between a base and a crown (flat sides, so it reads as stone). */
function rock(b: Builder, cx: number, cz: number, r: number, h: number, seed: number, c: Color): void {
  const rnd = (k: number): number => {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const sides = 7;
  const base = Y_YARD + 0.0012;
  const ring = (y: number, scale: number): number[] =>
    Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2 + rnd(k) * 0.4;
      const rr = r * scale * (0.7 + 0.5 * rnd(k + 9));
      return b.vertex(cx + Math.cos(a) * rr, y + (rnd(k + 20) - 0.5) * h * 0.15, cz + Math.sin(a) * rr * 0.8, c.clone().multiplyScalar(0.85 + 0.25 * rnd(k + 30)));
    });
  const low = ring(base, 1);
  const mid = ring(base + h * 0.6, 0.85);
  const crown = b.vertex(cx + (rnd(50) - 0.5) * r * 0.3, base + h, cz + (rnd(51) - 0.5) * r * 0.3, c.clone().multiplyScalar(1.12));
  for (let k = 0; k < sides; k += 1) {
    const n = (k + 1) % sides;
    b.indices.push(low[k]!, low[n]!, mid[n]!, low[k]!, mid[n]!, mid[k]!, low[k]!, mid[n]!, low[n]!, low[k]!, mid[k]!, mid[n]!);
    b.indices.push(mid[k]!, mid[n]!, crown, mid[k]!, crown, mid[n]!);
  }
}

/** A tuft of dune grass: a few thin blades. */
function tuft(b: Builder, x: number, z: number, seed: number): void {
  for (let k = 0; k < 6; k += 1) {
    const a = seed * 3 + k * 1.3;
    const lean = 0.012 + 0.01 * (k % 3);
    const y = Y_YARD + 0.0016;
    const c = TUFT[(k + Math.floor(seed)) % 3]!;
    const apex = b.vertex(x + Math.cos(a) * lean, y + 0.035 + 0.014 * (k % 2), z + Math.sin(a) * lean, c);
    const l = b.vertex(x - 0.004, y, z, c);
    const r = b.vertex(x + 0.004, y, z + 0.004, c);
    b.indices.push(l, r, apex, l, apex, r);
  }
}

/** A box turned by `yaw`: four sides and a top (a lounger, a log). */
function turnedBox(b: Builder, cx: number, cz: number, hl: number, hw: number, yaw: number, y0: number, y1: number, c: Color): void {
  const co = Math.cos(yaw);
  const si = Math.sin(yaw);
  const corner = (l: number, w: number, y: number): [number, number, number] => [cx + l * co - w * si, y, cz + l * si + w * co];
  const lo: Array<[number, number]> = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]];
  b.quad(lo.map(([l, w]) => corner(l, w, y1)), c);
  for (let i = 0; i < 4; i += 1) {
    const [l0, w0] = lo[i]!;
    const [l1, w1] = lo[(i + 1) % 4]!;
    b.quad([corner(l0, w0, y0), corner(l1, w1, y0), corner(l1, w1, y1), corner(l0, w0, y1)], c);
  }
}

/**
 * Beach life along both banks, set by the seed: boulders at the water line and in the shallows, scattered pebbles,
 * shells, driftwood, dune-grass tufts at the back of the sand, and on the town side parasols with loungers and towels.
 */
function beachDecor(b: Builder, city: City): void {
  const river = city.river!;
  const hash = (i: number, k: number): number => {
    const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const exitRoad = (x: number, z: number): boolean => Math.abs(x) < 2.4 || Math.abs(z) < 2.4; // the roads out of the town cross the beach here
  const total = Math.round(river.radius * 6);
  for (let i = 0; i < total; i += 1) {
    const a = ((i + hash(i, 1) * 0.9) / total) * Math.PI * 2;
    const side = hash(i, 2) < 0.5 ? -1 : 1;
    const along = (k: number): [number, number] => ringPoint(city, a, side * (river.halfWidth + k * BEACH_WIDTH));
    const [wx, wz] = along(0.02 + hash(i, 3) * 0.1);
    if (!exitRoad(wx, wz)) {
      const size = 0.07 + hash(i, 4) * 0.2 * hash(i, 4);
      rock(b, wx, wz, size, size * (0.7 + hash(i, 5) * 0.6), i, ROCKS[Math.floor(hash(i, 6) * ROCKS.length)]!);
      for (let n = 0; n < 3; n += 1) if (hash(i, 7 + n) < 0.6) rock(b, wx + size * (1.2 + n * 0.8) * (n % 2 ? -1 : 1), wz + size * 0.6 * n, size * (0.6 - 0.12 * n), size * (0.55 - 0.1 * n), i + 100 + n, ROCKS[Math.floor(hash(i, 8 + n) * ROCKS.length)]!);
    }
    for (let k = 0; k < 6; k += 1) { // pebbles and shells over the wet sand and sand
      const [px, pz] = along(0.05 + hash(i, 10 + k) * 0.6);
      if (exitRoad(px, pz)) continue;
      const r = 0.01 + hash(i, 20 + k) * 0.02;
      if (k % 3 === 0) turnedBox(b, px, pz, r * 1.4, r * 0.9, hash(i, 30 + k) * 3, Y_YARD + 0.0016, Y_YARD + 0.0016 + r, SHELL);
      else rock(b, px, pz, r, r * 0.8, i * 7 + k, PEBBLE[(i + k) % PEBBLE.length]!);
    }
    if (hash(i, 40) < 0.7) {
      const [tx, tz] = along(0.72 + hash(i, 41) * 0.22); // dune grass at the back of the beach
      if (!exitRoad(tx, tz)) tuft(b, tx, tz, i);
    }
    if (hash(i, 50) < 0.12) {
      const [dx, dz] = along(0.2 + hash(i, 51) * 0.4);
      if (!exitRoad(dx, dz)) turnedBox(b, dx, dz, 0.07 + hash(i, 52) * 0.06, 0.007, a + Math.PI / 2 + hash(i, 53) - 0.5, Y_YARD + 0.0016, Y_YARD + 0.014, DRIFT);
    }
  }
  const umbrellas = Math.round(river.radius * 0.9);
  for (let i = 0; i < umbrellas; i += 1) { // the town side: parasols, loungers and towels on the dry sand
    const a = ((i + hash(i, 60) * 0.8) / umbrellas) * Math.PI * 2;
    const [x, z] = ringPoint(city, a, -(river.halfWidth + (0.3 + hash(i, 61) * 0.3) * BEACH_WIDTH));
    if (exitRoad(x, z)) continue;
    const yaw = a + Math.PI / 2 + (hash(i, 62) - 0.5) * 0.5; // along the shore
    const y = Y_YARD + 0.0018;
    if (hash(i, 63) < 0.6) {
      const k = Math.floor(hash(i, 64) * PARASOL.length);
      b.box(x, z, 0.0025, 0.0025, y, y + 0.1, POLE);
      pyramid(b, x, z, 0.055, 0.055, y + 0.1, y + 0.135, PARASOL[k]!);
      pyramid(b, x, z, 0.03, 0.03, y + 0.1, y + 0.138, PARASOL[(k + 3) % PARASOL.length]!);
      turnedBox(b, x, z + 0.04, 0.05, 0.022, yaw, y, y + 0.012, LOUNGER);
      turnedBox(b, x - 0.04, z - 0.05, 0.045, 0.02, yaw + 0.1, y, y + 0.012, LOUNGER);
    } else {
      const k = Math.floor(hash(i, 65) * TOWEL.length);
      turnedBox(b, x, z, 0.05, 0.03, yaw, y, y + 0.002, TOWEL[k]!);
      turnedBox(b, x + 0.012, z, 0.01, 0.03, yaw, y + 0.002, y + 0.0028, TOWEL[(k + 1) % TOWEL.length]!);
    }
  }
}
