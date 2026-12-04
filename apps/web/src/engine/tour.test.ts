import { describe, expect, it } from 'vitest';
import { NEON_NOCTURNE } from '@/templates/default';
import type { Template } from '@/templates/generated';
import { TEST_CITY } from '@/templates/default/test-city';
import { tourFrame, tourHead, tourOf, tourRoute } from './tour';

const world = (environment: 'land' | 'underwater'): Template =>
  ({ ...(NEON_NOCTURNE as Template), id: `tour-${environment}`, mappings: [], fx: { ...(NEON_NOCTURNE as Template).fx, environment } }) as Template;

describe('tour line of a world without a town', () => {
  it('exists for a sea or sky world, not for a town and not for the default plate', () => {
    expect(tourOf(world('underwater'))?.domain).toBe('sea');
    expect(tourOf(world('land'))?.domain).toBe('sky');
    expect(tourOf(TEST_CITY)).toBeNull();
    expect(tourOf(NEON_NOCTURNE as Template)).toBeNull();
  });

  it('is a circle round the centre, with a unit heading along it, and a pure function of the time', () => {
    const tour = tourOf(world('underwater'))!;
    const route = tourRoute(tour);
    for (let t = 0; t < 200; t += 3.3) {
      const f = tourFrame(tour, tourHead(tour, t));
      expect(Math.hypot(f.x, f.z)).toBeCloseTo(tour.radius, 6);
      const p = route.at(t);
      expect(Math.hypot(p.hx, p.hz)).toBeCloseTo(1, 6);
      expect(p.hx * p.x + p.hz * p.z).toBeCloseTo(0, 6); // heading is the tangent
      expect(p.y).toBeGreaterThan(tour.height);
      expect(route.at(t)).toEqual(p);
    }
    expect(tour.length / tour.speed).toBeGreaterThanOrEqual(69); // a lap takes about a minute and more
  });
});
