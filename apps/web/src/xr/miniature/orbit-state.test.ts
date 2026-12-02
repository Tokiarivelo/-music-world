import { describe, expect, it } from 'vitest';
import { limitsFor, OrbitState } from './orbit-state';

describe('OrbitState (14-base-plans 2.2)', () => {
  const make = () => new OrbitState(limitsFor(40), 100);

  it('zoom stays within the limits', () => {
    const o = make();
    for (let i = 0; i < 100; i += 1) o.zoom(0.5);
    expect(o.distance).toBeCloseTo(40 * 0.45);
    for (let i = 0; i < 100; i += 1) o.zoom(2);
    expect(o.distance).toBeCloseTo(40 * 4.5);
  });

  it('the camera never goes under the ground nor flips over the top', () => {
    const o = make();
    o.rotate(0, 100000, 500); // drag down: the camera climbs
    expect(o.polar).toBeCloseTo(0.12);
    o.rotate(0, -100000, 500);
    expect(o.polar).toBeCloseTo(1.5);
    expect(o.position()[1]).toBeGreaterThan(0);
  });

  it('turning round keeps the distance to the middle', () => {
    const o = make();
    o.turn(2.1, 0.2);
    const [x, y, z] = o.position();
    expect(Math.hypot(x, y, z)).toBeCloseTo(o.distance);
  });

  it('a drag of one canvas height is half a turn', () => {
    const o = make();
    const a = o.azimuth;
    o.rotate(-500, 0, 500);
    expect(o.azimuth - a).toBeCloseTo(Math.PI);
  });
});
