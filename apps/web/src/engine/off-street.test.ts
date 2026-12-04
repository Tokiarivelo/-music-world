import { describe, expect, it } from 'vitest';
import { DEMO_ANALYSIS as demo } from './__fixtures__/demo-analysis';
import { PLAN_IDS, withPlan } from './base-plan';
import { cityOf, onStreet, settleOffStreets } from './city';
import { MOVING_KINDS } from './motion';
import { buildSpawnPlan } from './spawn-plan';
import { TEST_CITY } from '@/templates/default/test-city';

/** Nothing the plan places stands on a road of the plan in use (grid streets, ring roads, spokes, lanes). */
describe.each(PLAN_IDS)('objects of the plan %s stay off the streets', (id) => {
  for (const seed of [3, 11]) {
    it(`seed ${seed}: no fixed object centre is on the asphalt, and the plan is deterministic`, () => {
      const template = withPlan(TEST_CITY, id);
      const plan = buildSpawnPlan(demo, template, seed);
      const city = cityOf(plan.template, plan.seed);
      const fixed = plan.records.filter((r) => !MOVING_KINDS.has(r.kind) && !r.noteId.startsWith('scenery:placed:'));
      expect(fixed.length).toBeGreaterThan(0);
      for (const r of fixed) expect(onStreet(city, r.target.x, r.target.z, 0), `${r.kind} ${r.noteId} at ${r.target.x},${r.target.z}`).toBe(false);
      expect(buildSpawnPlan(demo, template, seed).records.map((r) => r.target)).toEqual(plan.records.map((r) => r.target));
    });
  }
});

describe('settleOffStreets', () => {
  it('leaves a clear point alone and moves a point on a road to its kerb, the same way every time', () => {
    const city = cityOf(withPlan(TEST_CITY, 'wheel'), 7);
    const p = city.paths.find((q) => q.kind === 'ring')!.pts[3]!;
    const a = settleOffStreets(city, p[0], p[1], 0.3);
    expect(onStreet(city, a.x, a.z, 0.3)).toBe(false);
    expect(settleOffStreets(city, p[0], p[1], 0.3)).toEqual(a);
    expect(settleOffStreets(city, a.x, a.z, 0.3)).toEqual(a);
  });
});
