/**
 * Roads that are not on the grid (`.kiro/specs/14-base-plans` phase 7): ring roads, spokes, a spiral and winding lanes drawn
 * as polylines over the town. Pure: a `PathSpec` of a base plan and the built radius give the same paths for a seed. The
 * grid streets stay (thinned by the plan); lots keep clear of these paths, radial and lane plans turn houses toward them.
 */
import { hashSeed, mulberry32, uniform } from './prng';

export type Pt = readonly [number, number];

export interface RoadPath {
  readonly pts: readonly Pt[];
  /** Half width of the carriageway (plate units). */
  readonly half: number;
  readonly kind: 'ring' | 'spoke' | 'lane' | 'spiral';
}

/** What a base plan asks for; every field is optional. */
export interface PathSpec {
  /** Ring roads, as shares of the built radius. */
  readonly rings?: readonly number[];
  /** Straight-ish roads from the keep to the edge, evenly spread. */
  readonly spokes?: number;
  /** Winding lanes that wander in from the edge toward the middle. */
  readonly lanes?: number;
  /** Turns of a spiral road from the middle to the edge (0 = none). */
  readonly spiral?: number;
  /** How far a ring or a spoke strays from a perfect shape, share of its radius. */
  readonly wobble?: number;
  /** Half width of the roads. */
  readonly half?: number;
}

const SEG = 0.5;

function ring(radius: number, wobble: number, lobes: number, phase: number): Pt[] {
  const n = Math.max(24, Math.ceil((2 * Math.PI * radius) / SEG));
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    const r = radius * (1 + wobble * Math.sin(lobes * a + phase));
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts; // last point = first: the ring is closed
}

/** The paths of a plan inside the built disc. `inner` is the radius kept clear in the middle (the keep). */
export function buildPaths(spec: PathSpec | undefined, built: number, inner: number, seed: number): RoadPath[] {
  if (!spec) return [];
  const rng = mulberry32(hashSeed(seed, 'paths'));
  const half = spec.half ?? 0.075;
  const wobble = spec.wobble ?? 0;
  const out: RoadPath[] = [];
  (spec.rings ?? []).forEach((share, i) => {
    out.push({ kind: 'ring', half, pts: ring(share * built, wobble, 2 + (i % 3), rng() * Math.PI * 2) });
  });
  const spokes = spec.spokes ?? 0;
  const base = rng() * Math.PI * 2;
  for (let i = 0; i < spokes; i += 1) {
    const a = base + (i / spokes) * Math.PI * 2;
    const r0 = Math.max(inner + 0.15, 0.2);
    const r1 = built * 0.99;
    const bend = (rng() - 0.5) * 2 * wobble * 4;
    const pts: Pt[] = [];
    for (let r = r0; r < r1; r += SEG) {
      const t = (r - r0) / (r1 - r0);
      const aa = a + bend * Math.sin(t * Math.PI);
      pts.push([Math.cos(aa) * r, Math.sin(aa) * r]);
    }
    pts.push([Math.cos(a) * r1, Math.sin(a) * r1]);
    out.push({ kind: 'spoke', half, pts });
  }
  for (let i = 0; i < (spec.lanes ?? 0); i += 1) {
    const a = ((i + rng() * 0.6) / (spec.lanes ?? 1)) * Math.PI * 2;
    const r = built * uniform(rng, 0.9, 0.99);
    let heading = a + Math.PI; // toward the centre
    const pts: Pt[] = [[Math.cos(a) * r, Math.sin(a) * r]];
    let x = pts[0]![0];
    let z = pts[0]![1];
    const stop = Math.max(inner + 0.3, built * uniform(rng, 0.12, 0.32));
    for (let step = 0; step < 400 && Math.hypot(x, z) > stop; step += 1) {
      const toward = Math.atan2(-z, -x);
      let d = toward - heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      heading += d * 0.12 + (rng() - 0.5) * 0.7; // a wandering lane that still goes somewhere
      x += Math.cos(heading) * SEG;
      z += Math.sin(heading) * SEG;
      if (Math.hypot(x, z) > built * 0.995) {
        const k = (built * 0.995) / Math.hypot(x, z);
        x *= k;
        z *= k;
      }
      pts.push([x, z]);
    }
    out.push({ kind: 'lane', half: half * 0.8, pts });
  }
  if ((spec.spiral ?? 0) > 0) {
    const turns = spec.spiral!;
    const r0 = Math.max(inner + 0.3, built * 0.1);
    const n = Math.ceil((turns * 2 * Math.PI * built * 0.6) / SEG);
    const a0 = rng() * Math.PI * 2;
    const pts: Pt[] = [];
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      const r = r0 + (built * 0.98 - r0) * t;
      const a = a0 + t * turns * Math.PI * 2;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    out.push({ kind: 'spiral', half, pts });
  }
  return out;
}

/** Distance from `(x, z)` to the edge of the nearest path (negative on a carriageway), and the tangent angle there. */
export function nearestPath(paths: readonly RoadPath[], x: number, z: number): { edge: number; angle: number } {
  let best = Infinity;
  let angle = 0;
  for (const path of paths) {
    const p = path.pts;
    for (let i = 1; i < p.length; i += 1) {
      const [ax, az] = p[i - 1]!;
      const [bx, bz] = p[i]!;
      const dx = bx - ax;
      const dz = bz - az;
      const len2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
      const d = Math.hypot(x - (ax + t * dx), z - (az + t * dz)) - path.half;
      if (d < best) {
        best = d;
        angle = Math.atan2(dz, dx);
      }
    }
  }
  return { edge: best, angle };
}

/** Is `(x, z)` on a path (plus `margin`)? */
export const onPath = (paths: readonly RoadPath[], x: number, z: number, margin = 0): boolean => paths.length > 0 && nearestPath(paths, x, z).edge < margin;

/** Where a ring road and a spoke meet: the only crossings of free plans that carry traffic (`traffic.ts`, `City.lights`). */
export interface PathCrossing {
  readonly x: number;
  readonly z: number;
  /** Unit tangent of the ring there, in the direction its cars drive. */
  readonly tx: number;
  readonly tz: number;
  /** Unit tangent of the spoke there, pointing outward (away from the keep). */
  readonly sx: number;
  readonly sz: number;
  readonly ring: number;
  readonly spoke: number;
  /** `|sin|` of the angle between the two roads (1 = square). */
  readonly sin: number;
}

/** Every ring × spoke crossing, by index into `paths`. Pure; the segments of both roads are short, so each pair meets at most once per segment pair. */
export function pathCrossings(paths: readonly RoadPath[]): PathCrossing[] {
  const out: PathCrossing[] = [];
  paths.forEach((ring, ri) => {
    if (ring.kind !== 'ring') return;
    paths.forEach((spoke, si) => {
      if (spoke.kind !== 'spoke') return;
      for (let i = 1; i < ring.pts.length; i += 1) {
        const [ax, az] = ring.pts[i - 1]!;
        const [bx, bz] = ring.pts[i]!;
        const rx = bx - ax;
        const rz = bz - az;
        for (let j = 1; j < spoke.pts.length; j += 1) {
          const [cx, cz] = spoke.pts[j - 1]!;
          const [dx, dz] = spoke.pts[j]!;
          const ux = dx - cx;
          const uz = dz - cz;
          const den = rx * uz - rz * ux;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((cx - ax) * uz - (cz - az) * ux) / den;
          const u = ((cx - ax) * rz - (cz - az) * rx) / den;
          if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
          const rl = Math.hypot(rx, rz) || 1;
          const ul = Math.hypot(ux, uz) || 1;
          out.push({ x: ax + rx * t, z: az + rz * t, tx: rx / rl, tz: rz / rl, sx: ux / ul, sz: uz / ul, ring: ri, spoke: si, sin: Math.abs(rx * uz - rz * ux) / (rl * ul) });
        }
      }
    });
  });
  return out;
}
