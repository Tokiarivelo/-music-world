import { describe, expect, it } from 'vitest';
import { BUILDING_VARIANT_FOOTPRINT, buildCity, cityOf, townPool } from './city';
import { DEMO_ANALYSIS } from './__fixtures__/demo-analysis';
import { buildSpawnPlan } from './spawn-plan';
import { streetTrafficOf } from './traffic';
import { TEST_CITY } from '@/templates/default/test-city';
import { chaseClearance, rideRoutes } from './ride';
import { cableCar, lotOnCorridor, metroLines, transitCorridors } from './transit';

const plan = (id: 'citadel' | 'wheel' | 'ring') => buildCity(7, 84, false, 2, false, 'city', undefined, undefined, undefined, id);

describe('ride routes', () => {
  it('a grid city offers metro A and B, a free plan offers its loop, a template without metro none', () => {
    const grid = buildCity(7, 84, false, 4);
    expect(metroLines(grid).length).toBeGreaterThan(0);
    expect(rideRoutes(grid, true).map((r) => r.id)).toEqual(expect.arrayContaining(['metro-A', 'metro-B']));
    expect(rideRoutes(plan('citadel'), true).map((r) => r.id)).toContain('loop');
    expect(rideRoutes(grid, false).every((r) => r.kind === 'cable')).toBe(true); // no metro: at most the cable car
  });

  it('every train, ring train, cabin and (up to four) street car of a world is a route of its own (R8)', () => {
    const grid = buildCity(7, 84, false, 4);
    const ids = rideRoutes(grid, true).map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['metro-A', 'metro-A-1', 'metro-B', 'metro-B-1']));
    expect(new Set(ids).size).toBe(ids.length);
    expect(rideRoutes(plan('citadel'), true).map((r) => r.id)).toEqual(expect.arrayContaining(['loop', 'loop-1', 'loop-2']));
    const a = rideRoutes(grid, true).filter((r) => r.id.startsWith('metro-A'));
    expect(a[0]!.at(40)).not.toEqual(a[1]!.at(40)); // two trains are never in the same place
  });

  it('a train offers a stop while it waits at a station and none while it runs; a street car never stops (R9)', () => {
    const grid = buildCity(7, 84, false, 4);
    const train = rideRoutes(grid, true).find((r) => r.id === 'metro-A')!;
    let stopped = 0;
    let running = 0;
    for (let t = 0; t < 120; t += 0.25) {
      const pose = train.at(t);
      const stop = train.stopAt(t);
      expect(stop === null).toBe(pose.moving);
      if (stop) {
        expect(stop).toEqual({ x: pose.x, z: pose.z });
        stopped += 1;
      } else running += 1;
    }
    expect(stopped).toBeGreaterThan(0);
    expect(running).toBeGreaterThan(0);
  });

  it('the seat moves with a unit heading, stays above the rails and is a pure function of the time', () => {
    for (const city of [buildCity(7, 84, false, 4), plan('wheel')]) {
      for (const route of rideRoutes(city, true)) {
        let moved = 0;
        let prev = route.at(0);
        for (let t = 0.2; t < 90; t += 0.2) {
          const p = route.at(t);
          expect(Math.hypot(p.hx, p.hz)).toBeCloseTo(1, 6);
          expect(p.y).toBeGreaterThan(0);
          expect(route.at(t)).toEqual(p);
          moved += Math.hypot(p.x - prev.x, p.z - prev.z);
          // no teleport between two frames, except at a terminus where the train reverses and the seat changes end
          if (p.hx * prev.hx + p.hz * prev.hz > 0) expect(Math.hypot(p.x - prev.x, p.z - prev.z)).toBeLessThan(0.5);
          prev = p;
        }
        expect(moved).toBeGreaterThan(5);
      }
    }
  });
});

describe('cable car ride', () => {
  it('hangs under the rope, faces the way it travels and turns round at the stations', () => {
    const city = buildCity(7, 84, false, 4);
    const route = rideRoutes(city, false).find((r) => r.id === 'cable');
    expect(route).toBeDefined();
    const car = cableCar(city)!;
    let flips = 0;
    let prev = route!.at(0);
    for (let t = 0.2; t < 120; t += 0.2) {
      const p = route!.at(t);
      expect(Math.hypot(p.hx, p.hz)).toBeCloseTo(1, 6);
      expect(p.y).toBeLessThan(car.height); // below the cable
      expect(p.y).toBeGreaterThan(0);
      if (p.hx * prev.hx + p.hz * prev.hz < 0) flips += 1;
      else expect(Math.hypot(p.x - prev.x, p.z - prev.z)).toBeLessThan(0.5);
      prev = p;
    }
    expect(flips).toBeGreaterThanOrEqual(2);
  });
});

describe('car ride', () => {
  it('rides the first car of the street traffic: on a street, facing the way it drives, waiting until the city reaches it', () => {
    const plan = buildSpawnPlan(DEMO_ANALYSIS, TEST_CITY, 3);
    const city = cityOf(plan.template, plan.seed);
    const traffic = streetTrafficOf(plan);
    const route = rideRoutes(city, false, traffic).find((r) => r.id === 'car');
    expect(route).toBeDefined();
    expect(rideRoutes(city, false, null).some((r) => r.id === 'car')).toBe(false);
    let prev = route!.at(0);
    let moved = 0;
    for (let t = 0.2; t < plan.durationSec; t += 0.2) {
      const p = route!.at(t);
      expect(Math.hypot(p.hx, p.hz)).toBeCloseTo(1, 6);
      expect(Math.hypot(p.x - prev.x, p.z - prev.z)).toBeLessThan(0.3); // a car does not jump
      expect(route!.at(t)).toEqual(p);
      moved += Math.hypot(p.x - prev.x, p.z - prev.z);
      prev = p;
    }
    expect(moved).toBeGreaterThan(3);
  });

  it('offers several cars, each on the road at its own place', () => {
    const plan = buildSpawnPlan(DEMO_ANALYSIS, TEST_CITY, 3);
    const cars = rideRoutes(cityOf(plan.template, plan.seed), false, streetTrafficOf(plan)).filter((r) => r.kind === 'car');
    expect(cars.length).toBeGreaterThan(1);
    expect(cars.length).toBeLessThanOrEqual(4);
    expect(cars.map((r) => r.id)[1]).toBe('car-1');
    const t = plan.durationSec / 2;
    expect(cars[0]!.at(t)).not.toEqual(cars[1]!.at(t));
  });
});

describe('car ride clearance (R6.5)', () => {
  it('the driver eye is never inside a building footprint nor on top of another car', () => {
    const plan = buildSpawnPlan(DEMO_ANALYSIS, TEST_CITY, 3);
    const city = cityOf(plan.template, plan.seed);
    const traffic = streetTrafficOf(plan);
    const route = rideRoutes(city, false, traffic).find((r) => r.id === 'car')!;
    const lots = townPool(city, 'building') as ReadonlyArray<{ x: number; z: number; variant: number }>;
    let worst = Infinity;
    for (let t = 0; t < plan.durationSec; t += 0.5) {
      const p = route.at(t);
      for (const lot of lots) {
        const half = (BUILDING_VARIANT_FOOTPRINT[lot.variant] ?? 0.4) * 0.5;
        expect(Math.abs(p.x - lot.x) < half && Math.abs(p.z - lot.z) < half).toBe(false);
      }
      for (let slot = 1; slot < traffic.caps.car; slot += 1) {
        const o = traffic.poseAt('car', slot, t);
        if (o) worst = Math.min(worst, Math.hypot(o.x - p.x, o.z - p.z));
      }
    }
    expect(worst).toBeGreaterThan(0.04 * city.propScale); // closest another car came to the eye
  });
});

describe('buildings clear of the transit and the follow camera', () => {
  it('no building of the town stands on a metro viaduct or under the cable span', () => {
    for (const city of [buildCity(7, 84, false, 4), buildCity(11, 84, false, 2)]) {
      const corridors = transitCorridors(city);
      for (const lot of townPool(city, 'building')) expect(lotOnCorridor(lot as never, corridors)).toBe(false);
    }
  });

  it('the follow camera is pulled in when a building stands between it and the vehicle, and left alone in the open', () => {
    const city = buildCity(7, 84, false, 4);
    const lot = townPool(city, 'building')[0] as { x: number; z: number };
    const from = { x: lot.x - 2, y: 0.1, z: lot.z };
    expect(chaseClearance(city, { x: 0, y: 30, z: 0 }, { x: 0, y: 40, z: 0 })).toBe(1);
    expect(chaseClearance(city, from, { x: lot.x + 2, y: 0.1, z: lot.z })).toBeLessThan(0.5);
    expect(chaseClearance(city, from, from)).toBe(1);
  });
});
