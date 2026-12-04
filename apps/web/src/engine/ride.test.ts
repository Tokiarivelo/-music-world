import { describe, expect, it } from 'vitest';
import { buildCity } from './city';
import { rideRoutes } from './ride';
import { metroLines } from './transit';

const plan = (id: 'citadel' | 'wheel' | 'ring') => buildCity(7, 84, false, 2, false, 'city', undefined, undefined, undefined, id);

describe('ride routes', () => {
  it('a grid city offers metro A and B, a free plan offers its loop, a template without metro none', () => {
    const grid = buildCity(7, 84, false, 4);
    expect(metroLines(grid).length).toBeGreaterThan(0);
    expect(rideRoutes(grid, true).map((r) => r.id)).toEqual(['metro-A', 'metro-B']);
    expect(rideRoutes(plan('citadel'), true).map((r) => r.id)).toContain('loop');
    expect(rideRoutes(grid, false)).toEqual([]);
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
