import { describe, expect, it } from 'vitest';
import { BASE_PLANS, PLAN_IDS } from './base-plan';
import { buildCity } from './city';
import { buildPaths, nearestPath, onPath } from './road-paths';

const city = (id: (typeof PLAN_IDS)[number], seed = 7) => buildCity(seed, 84, false, 2, false, 'city', undefined, undefined, undefined, id);

describe('free roads (14-base-plans phase 7)', () => {
  it('a ring road is closed and round, spokes run from the keep to the edge, lanes wander inward', () => {
    const paths = buildPaths({ rings: [0.5], spokes: 3, lanes: 2, spiral: 1.5, wobble: 0 }, 20, 1, 3);
    expect(paths.map((p) => p.kind).sort()).toEqual(['lane', 'lane', 'ring', 'spiral', 'spoke', 'spoke', 'spoke']);
    const ring = paths.find((p) => p.kind === 'ring')!;
    for (const [x, z] of ring.pts) expect(Math.hypot(x, z)).toBeCloseTo(10, 5);
    expect(ring.pts[0]![0]).toBeCloseTo(ring.pts[ring.pts.length - 1]![0], 6);
    expect(ring.pts[0]![1]).toBeCloseTo(ring.pts[ring.pts.length - 1]![1], 6);
    for (const p of paths.filter((q) => q.kind === 'lane')) expect(Math.hypot(...p.pts[p.pts.length - 1]!)).toBeLessThan(Math.hypot(...p.pts[0]!));
  });

  it('is deterministic for a seed and different for another', () => {
    const a = buildPaths(BASE_PLANS.organic.paths, 20, 0, 1);
    expect(buildPaths(BASE_PLANS.organic.paths, 20, 0, 1)).toEqual(a);
    expect(buildPaths(BASE_PLANS.organic.paths, 20, 0, 2)).not.toEqual(a);
  });

  it('nearestPath measures from the edge of the road and gives its direction', () => {
    const paths = buildPaths({ spokes: 1, wobble: 0, half: 0.1 }, 20, 0, 1);
    const [mx, mz] = paths[0]!.pts[5]!;
    expect(onPath(paths, mx, mz)).toBe(true);
    expect(nearestPath(paths, mx, mz).edge).toBeLessThan(0);
    expect(onPath(paths, 100, 100, 1)).toBe(false);
  });

  it('the plain ring has no free road; citadel, bastion, wheel, organic and spiral draw no grid', () => {
    expect(city('ring').paths).toHaveLength(0);
    expect(city('ring').free).toBe(false);
    for (const id of ['citadel', 'bastion', 'wheel', 'organic', 'spiral'] as const) {
      const c = city(id);
      expect(c.free, id).toBe(true);
      expect(c.streets, id).toHaveLength(0);
      expect(c.paths.length, id).toBeGreaterThan(0);
    }
  });

  it('no house stands on a free road and every plan keeps its lots inside the built disc', () => {
    for (const id of PLAN_IDS) {
      const c = city(id);
      for (const lot of c.lots) {
        if (c.paths.length > 0) expect(nearestPath(c.paths, lot.x, lot.z).edge, id).toBeGreaterThan(0.1);
        expect(Math.hypot(lot.x, lot.z), id).toBeLessThan(c.built + 0.2);
      }
    }
  });

  it('a house of a lane plan lines up with the road beside it', () => {
    const c = city('organic');
    const lot = c.lots[0]!;
    const angle = nearestPath(c.paths, lot.x, lot.z).angle;
    const diff = Math.abs(Math.atan2(Math.sin(lot.yaw - angle), Math.cos(lot.yaw - angle)));
    expect(Math.min(diff, Math.abs(Math.PI - diff))).toBeLessThan(0.35);
  });
});
