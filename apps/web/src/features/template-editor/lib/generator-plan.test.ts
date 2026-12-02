import { describe, expect, it } from 'vitest';
import { withGeneratorValues, withPlan, landParamDefs } from './generator-params';

describe('withPlan (14-base-plans 1.5)', () => {
  it('sets the plan and keeps the other groups', () => {
    const g = withPlan({ bridge: null, land: { river: 2, riverOuter: null, mountainR: null, mountainH: null, mountainPush: null }, roads: null, rail: null, plan: null }, 'citadel');
    expect(g?.plan).toBe('citadel');
    expect(g?.land?.river).toBe(2);
  });
  it('the ring or none clears it, and an empty generators block becomes null', () => {
    expect(withPlan(null, 'ring')).toBeNull();
    expect(withPlan({ bridge: null, land: null, roads: null, rail: null, plan: 'hamlet' }, 'ring')).toBeNull();
  });
  it('editing a group keeps the plan', () => {
    const defs = landParamDefs('x');
    const g = withGeneratorValues({ bridge: null, land: null, roads: null, rail: null, plan: 'island' }, 'land', defs, { river: 3 });
    expect(g?.plan).toBe('island');
    expect(g?.land?.river).toBe(3);
  });
});
