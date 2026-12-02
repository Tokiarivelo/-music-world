import { describe, expect, it } from 'vitest';
import { PLAN_IDS } from '@/engine/base-plan';
import { buildCity, onStreet } from '@/engine/city';
import { buildFarmland, hasFarmland } from './farm-geometry';
import { Builder, DAY_TONE } from './ground-builder';

const city = (id: (typeof PLAN_IDS)[number]) => buildCity(7, 84, false, 2, false, 'city', undefined, undefined, undefined, id);

describe('plan farmland (14-base-plans 1.3)', () => {
  it('the ring plan has no farmland; plans with a small built disc have', () => {
    expect(hasFarmland(city('ring'))).toBe(false);
    expect(hasFarmland(city('hamlet'))).toBe(true);
    expect(hasFarmland(city('island'))).toBe(true);
  });

  it('fields stay between the built disc and the river bank, off the roads, within budget', () => {
    for (const id of PLAN_IDS) {
      const c = city(id);
      const b = new Builder(DAY_TONE);
      buildFarmland(b, c);
      const tris = b.indices.length / 3;
      expect(tris, id).toBeLessThan(6000);
      if (!hasFarmland(c)) {
        expect(tris).toBe(0);
        continue;
      }
      expect(tris, id).toBeGreaterThan(100);
      for (let i = 0; i < b.positions.length; i += 3) {
        const r = Math.hypot(b.positions[i]!, b.positions[i + 2]!);
        expect(r, id).toBeGreaterThanOrEqual(c.built);
        expect(r, id).toBeLessThanOrEqual(c.limit + 1e-6);
      }
    }
    const c = city('hamlet');
    const b = new Builder(DAY_TONE);
    buildFarmland(b, c);
    // No field centre on a street.
    let on = 0;
    for (let i = 0; i < b.positions.length; i += 3) if (onStreet(c, b.positions[i]!, b.positions[i + 2]!, -0.1)) on += 1;
    expect(on).toBeLessThan(b.positions.length / 3 / 10);
  });
});
