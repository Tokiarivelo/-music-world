import { describe, expect, it } from 'vitest';
import { BASE_PLANS, PLAN_IDS } from './base-plan';
import { buildCity, GARDEN_ROAD_CLEAR, lampSpots, LOT_ROAD_CLEAR, MONUMENT_ROAD_CLEAR, onStreet, ROADSIDE_ROAD_CLEAR, walkStartZ } from './city';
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

describe('life on free roads (14-base-plans 7.3)', () => {
  it('lamps stand along the roads of a free plan', async () => {
    const { lampSpots } = await import('./city');
    for (const id of ['citadel', 'wheel', 'organic'] as const) {
      const c = city(id);
      const lamps = lampSpots(c);
      expect(lamps.length, id).toBeGreaterThan(10);
      for (const l of lamps) expect(nearestPath(c.paths, l.x, l.z).edge, id).toBeLessThan(0.2);
    }
  });

  it('cars circle the ring roads of a free plan and stay on them', async () => {
    const { DEFAULT_TEMPLATE } = await import('@/templates/default');
    const { withPlan } = await import('./base-plan');
    const { DEMO_ANALYSIS } = await import('./__fixtures__/demo-analysis');
    const { buildSpawnPlan } = await import('./spawn-plan');
    const { streetTrafficOf } = await import('./traffic');
    const { cityOf } = await import('./city');
    const plan = buildSpawnPlan(DEMO_ANALYSIS, withPlan(DEFAULT_TEMPLATE, 'citadel'), 3);
    const c = cityOf(plan.template, plan.seed);
    expect(c.free).toBe(true);
    const traffic = streetTrafficOf(plan);
    expect(traffic.caps.car).toBeGreaterThan(0);
    let seen = 0;
    for (let t = 0; t <= plan.durationSec; t += 5) {
      for (let slot = 0; slot < traffic.caps.car; slot += 1) {
        const p = traffic.poseAt('car', slot, t);
        if (!p) continue;
        seen += 1;
        expect(nearestPath(c.paths.filter((q) => q.kind === 'ring' || q.kind === 'spoke'), p.x, p.z).edge).toBeLessThan(0);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

/** Nothing stands on a road (circular and every other plan): the shared test is `nearestPath(...).edge` ≥ the clearance of the class. */
describe('objects beside the roads, never on them', () => {
  it.each(PLAN_IDS)('plan %s: lots, gardens, monuments, roadside spots and lamps clear the roads', (id) => {
    for (const seed of [3, 7, 21]) {
      const c = city(id, seed);
      if (c.paths.length === 0) continue;
      for (const lot of c.lots) expect(nearestPath(c.paths, lot.x, lot.z).edge, `${id} lot`).toBeGreaterThanOrEqual(LOT_ROAD_CLEAR);
      for (const g of c.gardens) expect(nearestPath(c.paths, g.x, g.z).edge, `${id} garden`).toBeGreaterThanOrEqual(GARDEN_ROAD_CLEAR);
      for (const m of c.monuments) if (m.key >= 0) expect(nearestPath(c.paths, m.x, m.z).edge, `${id} monument`).toBeGreaterThanOrEqual(MONUMENT_ROAD_CLEAR);
      for (const r of c.roadside) expect(nearestPath(c.paths, r.x, r.z).edge, `${id} roadside`).toBeGreaterThanOrEqual(ROADSIDE_ROAD_CLEAR);
      for (const l of lampSpots(c)) expect(nearestPath(c.paths, l.x, l.z).edge, `${id} lamp`).toBeGreaterThan(0.01);
    }
  });

  it('a free plan has no lamp or signal on its invisible grid', () => {
    for (const id of ['wheel', 'citadel', 'bastion', 'organic', 'spiral'] as const) {
      const c = city(id);
      for (const l of lampSpots(c)) {
        const near = c.paths.some((p) => p.pts.some(([x, z]) => Math.hypot(x - l.x, z - l.z) < p.half + 0.4));
        expect(near, `${id} lamp at ${l.x},${l.z}`).toBe(true);
      }
    }
  });
});

describe('walk start', () => {
  it.each(PLAN_IDS)('plan %s: the start is on a road when one crosses the axis, and is deterministic', (id) => {
    const c = city(id);
    const z = walkStartZ(c, c.keep > 0 ? c.keep + 0.35 : 1);
    if (z === null) return;
    expect(onStreet(c, 0, z, -0.06)).toBe(true);
    expect(walkStartZ(c, c.keep > 0 ? c.keep + 0.35 : 1)).toBe(z);
  });
});
