import { describe, expect, it } from 'vitest';
import { DEMO_ANALYSIS as demo } from './__fixtures__/demo-analysis';
import { withPlan } from './base-plan';
import { cityOf, signalColor, signalPhase } from './city';
import { pathCrossings } from './road-paths';
import { rideRoutes } from './ride';
import { buildSpawnPlan } from './spawn-plan';
import { streetTrafficOf } from './traffic';
import { TEST_CITY } from '@/templates/default/test-city';

/** Free plans (14-base-plans 8.3): cars on the spokes, a stop line and a signal at every ring × spoke crossing. */
describe.each(['wheel', 'citadel', 'bastion'] as const)('traffic on the free plan %s', (id) => {
  const plan = buildSpawnPlan(demo, withPlan(TEST_CITY, id), 3);
  const city = cityOf(plan.template, plan.seed);
  const traffic = streetTrafficOf(plan);
  const crossings = pathCrossings(city.paths);
  const all = (t: number) => {
    const out: { kind: 'car' | 'bicycle'; slot: number; x: number; z: number }[] = [];
    for (const kind of ['car', 'bicycle'] as const) for (let slot = 0; slot < traffic.caps[kind]; slot += 1) {
      const p = traffic.poseAt(kind, slot, t);
      if (p) out.push({ kind, slot, x: p.x, z: p.z });
    }
    return out;
  };

  it('has four signal heads at each crossing of a ring and a spoke', () => {
    expect(crossings.length).toBeGreaterThan(0);
    const heads = city.lights.filter((l) => crossings.some((c) => Math.hypot(l.x - c.x, l.z - c.z) < 0.4));
    expect(heads.length).toBeGreaterThanOrEqual(crossings.length * 4 - 8); // a crossing in a lake or beyond the limit has none
  });

  it('keeps every vehicle on a road', () => {
    for (let t = 0; t <= plan.durationSec; t += 5) {
      for (const p of all(t)) {
        const near = city.paths.some((path) => path.pts.some(([x, z], i) => i > 0 && Math.hypot(x - p.x, z - p.z) < 0.6));
        expect(near, `${p.kind} ${p.slot} at ${t}`).toBe(true);
      }
    }
  });

  it('keeps vehicles apart, runs some on the spokes and stops some at a crossing', () => {
    const spokes = city.paths.filter((p) => p.kind === 'spoke');
    const onSpoke = (x: number, z: number): boolean => spokes.some((sp) => sp.pts.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.1));
    let spokeCars = 0;
    let stoppedAtCrossing = 0;
    let last = new Map<string, { x: number; z: number }>();
    for (let t = 20; t < Math.min(120, plan.durationSec); t += 0.2) {
      const now = all(t);
      for (const [i, a] of now.entries()) {
        for (const b of now.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.kind}${a.slot}/${b.kind}${b.slot} at ${t}`).toBeGreaterThan(0.05);
        const before = last.get(`${a.kind}${a.slot}`);
        if (onSpoke(a.x, a.z)) spokeCars += 1;
        if (before && Math.hypot(a.x - before.x, a.z - before.z) < 0.002 && crossings.some((c) => Math.hypot(a.x - c.x, a.z - c.z) < 0.35)) stoppedAtCrossing += 1;
      }
      last = new Map(now.map((p) => [`${p.kind}${p.slot}`, p]));
    }
    expect(spokeCars).toBeGreaterThan(0);
    expect(stoppedAtCrossing).toBeGreaterThan(0);
  });
});

/** The vehicle of "See my vehicle" is the one drawn: the route pose is the traffic pose of its slot, at every time. */
describe.each(['wheel', 'citadel', 'bastion'] as const)('followed car on the free plan %s', (id) => {
  const plan = buildSpawnPlan(demo, withPlan(TEST_CITY, id), 3);
  const city = cityOf(plan.template, plan.seed);
  const traffic = streetTrafficOf(plan);

  it('the ride route of a car sits on the road where the street car is drawn', () => {
    const cars = rideRoutes(city, false, traffic).filter((r) => r.kind === 'car');
    expect(cars.length).toBeGreaterThan(0);
    cars.forEach((route, slot) => {
      for (let t = 0; t <= plan.durationSec; t += 7) {
        const seat = route.at(t);
        const drawn = traffic.poseAt('car', slot, t);
        if (!drawn) continue; // not on the road yet: the roadster waits at its first place
        expect(seat.x).toBeCloseTo(drawn.x, 6);
        expect(seat.z).toBeCloseTo(drawn.z, 6);
        expect(route.at(t)).toEqual(seat); // pure in t
      }
    });
  });
});
