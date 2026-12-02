import { describe, expect, it } from 'vitest';
import { customisedGenerators } from './lib-generators';

const NONE = { towerAlong: null, towerAcross: null, towerUp: null, pylonUp: null, pylonWide: null, truss: null, gateAlong: null, gateUp: null };

describe('customisedGenerators (13-authored-models 8.6)', () => {
  it('lists only the groups with a value set', () => {
    expect(customisedGenerators({ generators: null })).toEqual([]);
    expect(customisedGenerators({ generators: { bridge: NONE, land: null, roads: null, rail: { gauge: 0.04, tieSpacing: null }, plan: null } })).toEqual(['rail']);
    expect(customisedGenerators({ generators: { bridge: { ...NONE, truss: 0.1 }, land: null, roads: { pitch: 5, streetHalf: null, sidewalk: null }, rail: null, plan: null } })).toEqual(['bridge', 'roads']);
  });
});
