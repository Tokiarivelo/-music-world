import { describe, expect, it } from 'vitest';
import { NEON_NOCTURNE } from '@/templates/default';
import type { Template } from '@/templates/generated';
import { TEST_CITY } from '@/templates/default/test-city';
import { podArc, tourFrame, tourOf, tourRoutes, tourRun, TOUR_EASE_SEC, TOUR_VEHICLES } from './tour';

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
    const route = tourRoutes(tour)[0]!;
    for (let t = 0; t < 200; t += 3.3) {
      const f = tourFrame(tour, podArc(tour, 0, t) + tour.eyeForward);
      expect(Math.hypot(f.x, f.z)).toBeCloseTo(tour.radius, 6);
      expect(route.id).toBe('tour-0');
      const p = route.at(t);
      expect(Math.hypot(p.hx, p.hz)).toBeCloseTo(1, 6);
      expect(p.hx * p.x + p.hz * p.z).toBeCloseTo(0, 6); // heading is the tangent
      expect(p.y).toBeGreaterThan(tour.height - tour.carLength); // the eye is in the pod, near the ring
      expect(route.at(t)).toEqual(p);
    }
    expect(tour.length / tour.speed).toBeGreaterThanOrEqual(69); // a lap takes about a minute and more
  });
});

describe('tour variety and pods', () => {
  it('every template gets a vehicle of its domain, a rail style, and its own ring; pods are boardable one by one', () => {
    const styles = new Set<string>();
    const radii = new Set<number>();
    for (let i = 0; i < 24; i += 1) {
      const sea = tourOf({ ...world('underwater'), id: `sea-${i}` })!;
      const sky = tourOf({ ...world('land'), id: `sky-${i}` })!;
      expect(TOUR_VEHICLES[sea.vehicle].domain).toBe('sea');
      expect(TOUR_VEHICLES[sky.vehicle].domain).toBe('sky');
      styles.add(sea.vehicle);
      styles.add(sky.vehicle);
      styles.add(sea.rail);
      radii.add(sea.radius);
    }
    expect(styles.size).toBeGreaterThanOrEqual(7); // 4 vehicles and 3 rails all turn up
    expect(radii.size).toBeGreaterThan(5);
    const tour = tourOf(world('underwater'))!;
    const routes = tourRoutes(tour);
    expect(routes.map((r) => r.id)).toEqual(['tour-0', 'tour-1', 'tour-2']);
    const a = routes[0]!.at(40);
    const b = routes[1]!.at(40);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(tour.carLength); // a pod behind the first
  });
});

describe('soft start', () => {
  it('starts at rest, never goes back, never jumps, and reaches the cruise speed', () => {
    const tour = tourOf(world('underwater'))!;
    expect(tourRun(tour, 0)).toBe(0);
    expect(tourRun(tour, -5)).toBe(0);
    let last = 0;
    for (let t = 0.05; t < 40; t += 0.05) {
      const run = tourRun(tour, t);
      expect(run).toBeGreaterThanOrEqual(last);
      expect(run - last).toBeLessThanOrEqual(tour.speed * 0.05 + 1e-9); // never faster than cruise
      last = run;
    }
    const t = TOUR_EASE_SEC + 10;
    expect(tourRun(tour, t + 1) - tourRun(tour, t)).toBeCloseTo(tour.speed, 9);
  });
});
