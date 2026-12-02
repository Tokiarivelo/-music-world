/**
 * Walls, gates, towers and the keep plinth of a base plan (`engine/base-plan.ts`), drawn into the ground mesh so they cost
 * no extra draw call. Pure geometry in plate metres from the same `City` the placement uses: a gate stands wherever a street
 * crosses a wall, no house stands on a wall.
 */
import { Color } from 'three';
import { onStreet, wallRadius, type City, type CityWall } from '@/engine/city';
import { METRO_HALF_WIDTH, type LoopLine, type RailLine } from '@/engine/transit';
import { pyramid, type Builder } from './ground-builder';

const STONE = new Color('#a39e92');
const STONE_DARK = new Color('#7d796f');
const STONE_TOP = new Color('#b9b4a6');
const ROOF = new Color('#8a4b3a');
const PLINTH = new Color('#9b9588');
const PLINTH_TOP = new Color('#8fa56e');
/** Length of a wall segment and the gap kept either side of a street axis (plate units). */
export const WALL_STEP = 0.9;
const GATE_MARGIN = 0.2;
const MERLON = 0.05;

/** Segments of one wall: `gate` where a street passes through (no wall there). */
export interface WallSegment {
  readonly a: number;
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
  readonly gate: boolean;
}

export function wallSegments(city: City, wall: CityWall): WallSegment[] {
  const n = Math.max(24, Math.ceil((2 * Math.PI * wall.radius) / WALL_STEP));
  const out: WallSegment[] = [];
  for (let i = 0; i < n; i += 1) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const r0 = wallRadius(wall, a0);
    const r1 = wallRadius(wall, a1);
    const x0 = Math.cos(a0) * r0;
    const z0 = Math.sin(a0) * r0;
    const x1 = Math.cos(a1) * r1;
    const z1 = Math.sin(a1) * r1;
    out.push({ a: a0, x0, z0, x1, z1, gate: onStreet(city, (x0 + x1) / 2, (z0 + z1) / 2, GATE_MARGIN) });
  }
  return out;
}

function tower(b: Builder, x: number, z: number, w: number, height: number): void {
  b.box(x, z, w, w, 0, height + 0.08, STONE_DARK);
  pyramid(b, x, z, w * 1.25, w * 1.25, height + 0.08, height + 0.08 + w * 1.6, ROOF);
}

function oneWall(b: Builder, city: City, wall: CityWall): void {
  const segs = wallSegments(city, wall);
  const h = wall.height;
  const half = wall.thick / 2;
  const n = segs.length;
  const everyTower = Math.max(2, Math.round(wall.tower / WALL_STEP));
  segs.forEach((s, i) => {
    const prev = segs[(i + n - 1) % n]!;
    const next = segs[(i + 1) % n]!;
    if (s.gate) return;
    const dx = s.x1 - s.x0;
    const dz = s.z1 - s.z0;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * half;
    const nz = (dx / len) * half;
    // Two faces and a walkway on top.
    b.wall(s.x0 + nx, s.z0 + nz, s.x1 + nx, s.z1 + nz, 0, h, STONE);
    b.wall(s.x0 - nx, s.z0 - nz, s.x1 - nx, s.z1 - nz, 0, h, STONE_DARK);
    b.quad([[s.x0 + nx, h, s.z0 + nz], [s.x1 + nx, h, s.z1 + nz], [s.x1 - nx, h, s.z1 - nz], [s.x0 - nx, h, s.z0 - nz]], STONE_TOP);
    if (i % 3 === 0) {
      b.box((s.x0 + s.x1) / 2 + nx * 0.72, (s.z0 + s.z1) / 2 + nz * 0.72, Math.abs(dx) * 0.3 + 0.012, Math.abs(dz) * 0.3 + 0.012, h, h + MERLON, STONE);
    }
    if (i % everyTower === 0 || prev.gate || next.gate) tower(b, s.x0, s.z0, half * 1.5 + 0.02, h);
  });
}

const PORTAL = new Color('#4a4640');

/**
 * Where a metro line crosses a wall the wall closes over the track: a stone lintel above the train spans the gate, so the
 * train runs through a tunnel (the street stays open under the viaduct). Plate units; `scale` is the city transit scale.
 */
function tunnels(b: Builder, city: City, wall: CityWall, lines: readonly RailLine[]): void {
  const scale = city.transitScale;
  for (const line of lines) {
    const bottom = (line.height + 0.3) * scale;
    if (bottom > wall.height - 0.1) continue;
    const gate = (line.axis === 'x' ? city.streetHalf : city.avenueHalf) + GATE_MARGIN;
    const at = (u: number): number => {
      const x = line.axis === 'x' ? u : line.at;
      const z = line.axis === 'x' ? line.at : u;
      return Math.hypot(x, z) - wallRadius(wall, Math.atan2(z, x));
    };
    const step = 0.1;
    for (let u = line.from; u < line.to; u += step) {
      if (at(u) * at(u + step) > 0) continue;
      const centre = u + step / 2;
      const along = wall.thick / 2 + 0.08;
      const cx = line.axis === 'x' ? centre : line.at;
      const cz = line.axis === 'x' ? line.at : centre;
      const hx = line.axis === 'x' ? along : gate;
      const hz = line.axis === 'x' ? gate : along;
      b.box(cx, cz, hx, hz, bottom, wall.height, STONE);
      b.quad([[cx - hx, wall.height, cz - hz], [cx - hx, wall.height, cz + hz], [cx + hx, wall.height, cz + hz], [cx + hx, wall.height, cz - hz]], STONE_TOP);
      // the dark mouth of the tunnel on both faces
      const m = 0.012;
      if (line.axis === 'x') for (const side of [-1, 1]) b.quad([[cx + side * (hx + m), bottom - 0.12, cz - hz], [cx + side * (hx + m), bottom - 0.12, cz + hz], [cx + side * (hx + m), bottom, cz + hz], [cx + side * (hx + m), bottom, cz - hz]], PORTAL);
      else for (const side of [-1, 1]) b.quad([[cx - hx, bottom - 0.12, cz + side * (hz + m)], [cx + hx, bottom - 0.12, cz + side * (hz + m)], [cx + hx, bottom, cz + side * (hz + m)], [cx - hx, bottom, cz + side * (hz + m)]], PORTAL);
      break;
    }
  }
}

/**
 * Where the metro loop (a ring polyline, not an axis line) crosses a wall: the same stone lintel over the track, turned
 * to the direction of the crossing segment. Returns how many tunnels were drawn.
 */
export function loopTunnels(b: Builder, city: City, wall: CityWall, loop: LoopLine): number {
  const bottom = (loop.height + 0.3) * city.transitScale;
  if (bottom > wall.height - 0.1) return 0;
  const gate = METRO_HALF_WIDTH * city.transitScale + 0.08;
  const along = wall.thick / 2 + 0.08;
  const over = (i: number): number => Math.hypot(loop.pts[i]![0], loop.pts[i]![1]) - wallRadius(wall, Math.atan2(loop.pts[i]![1], loop.pts[i]![0]));
  let count = 0;
  for (let i = 0; i + 1 < loop.pts.length; i += 1) {
    if (over(i) * over(i + 1) > 0) continue;
    const [x0, z0] = loop.pts[i]!;
    const [x1, z1] = loop.pts[i + 1]!;
    const len = Math.hypot(x1 - x0, z1 - z0) || 1;
    const ux = (x1 - x0) / len; // along the track
    const uz = (z1 - z0) / len;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const corner = (a: number, c: number): [number, number] => [cx + ux * a * along - uz * c * gate, cz + uz * a * along + ux * c * gate];
    const ring = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    for (let k = 0; k < 4; k += 1) {
      const p = ring[k]!;
      const q = ring[(k + 1) % 4]!;
      b.wall(p[0], p[1], q[0], q[1], bottom, wall.height, STONE);
    }
    b.quad(ring.map(([x, z]) => [x, wall.height, z] as const), STONE_TOP);
    for (const a of [-1, 1]) {
      const p = corner(a * 1.001, -1);
      const q = corner(a * 1.001, 1);
      b.wall(p[0], p[1], q[0], q[1], bottom - 0.12, bottom, PORTAL);
    }
    count += 1;
  }
  return count;
}

/** A stepped round plinth for the keep at the centre of the plan. */
function plinth(b: Builder, radius: number): void {
  const steps: ReadonlyArray<readonly [number, number]> = [[1, 0.02], [0.82, 0.035], [0.62, 0.05]];
  const sides = 28;
  for (const [share, y] of steps) {
    const r = radius * share;
    const centre = b.vertex(0, y, 0, PLINTH_TOP);
    for (let i = 0; i < sides; i += 1) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const p0 = b.vertex(Math.cos(a0) * r, y, Math.sin(a0) * r, PLINTH_TOP);
      const p1 = b.vertex(Math.cos(a1) * r, y, Math.sin(a1) * r, PLINTH_TOP);
      b.indices.push(centre, p1, p0, centre, p0, p1);
      b.wall(Math.cos(a0) * r, Math.sin(a0) * r, Math.cos(a1) * r, Math.sin(a1) * r, 0, y, PLINTH);
    }
  }
}

/** Walls, gate towers and the keep plinth of the city's plan; nothing for the ring. */
export function buildPlanGeometry(b: Builder, city: City, metro: readonly RailLine[] = [], loops: readonly LoopLine[] = []): void {
  for (const wall of city.walls) {
    oneWall(b, city, wall);
    tunnels(b, city, wall, metro);
    for (const loop of loops) loopTunnels(b, city, wall, loop);
  }
  if (city.keep > 0) plinth(b, city.keep);
}
