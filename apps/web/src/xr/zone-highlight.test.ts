import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PLATE_INSET } from '@/engine/constants';
import { zoneToPlateRect } from './zone-highlight';

const zone = (xMin: number, xMax: number, zMin: number, zMax: number) => ({ xMin, xMax, zMin, zMax, color: '#22d3ee' });

describe('zoneToPlateRect', () => {
  it('maps the whole zone to the inset plate', () => {
    const r = zoneToPlateRect(zone(-1, 1, -1, 1), 100);
    expect(r).toEqual({ cx: 0, cz: 0, w: 100 * PLATE_INSET, d: 100 * PLATE_INSET, color: '#22d3ee' });
  });

  it('puts "far" at negative z and "right" at positive x', () => {
    expect(zoneToPlateRect(zone(-1, 1, -1, 0), 40).cz).toBeLessThan(0);
    expect(zoneToPlateRect(zone(0, 1, -1, 1), 40).cx).toBeGreaterThan(0);
  });

  it('orders and clamps bounds, and always stays inside the plate', () => {
    fc.assert(
      fc.property(fc.double({ min: -3, max: 3, noNaN: true }), fc.double({ min: -3, max: 3, noNaN: true }), fc.double({ min: -3, max: 3, noNaN: true }), fc.double({ min: -3, max: 3, noNaN: true }), (a, b, c, d) => {
        const r = zoneToPlateRect(zone(a, b, c, d), 60);
        const half = 30 * PLATE_INSET;
        expect(r.w).toBeGreaterThanOrEqual(0);
        expect(r.d).toBeGreaterThanOrEqual(0);
        expect(Math.abs(r.cx) + r.w / 2).toBeLessThanOrEqual(half + 1e-9);
        expect(Math.abs(r.cz) + r.d / 2).toBeLessThanOrEqual(half + 1e-9);
      }),
    );
  });
});
