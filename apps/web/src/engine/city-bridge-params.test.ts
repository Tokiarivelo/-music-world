import { describe, expect, it } from 'vitest';
import type { Template } from '@/templates/generated';
import { bridgeSpecOf, cityOf, DEFAULT_RAIL, STREET_HALF } from './city';
import { DEFAULT_TEMPLATE } from '@/templates/default';

describe('template bridge parameters (13-authored-models 8.2)', () => {
  it('a template override replaces the proportions of the city, the rest stays', () => {
    const plain = cityOf(DEFAULT_TEMPLATE as Template, 1);
    const edited = cityOf({ ...DEFAULT_TEMPLATE, generators: { bridge: { towerUp: 3 } } } as Template, 1);
    expect(edited.bridgeSpec.towerUp).toBe(3);
    expect(edited.bridgeSpec.towerAlong).toBe(plain.bridgeSpec.towerAlong);
    expect(plain.bridgeSpec).toEqual(bridgeSpecOf(plain.streetHalf));
    expect(plain.streetHalf).toBe(STREET_HALF);
  });

  it('land values of the template change the river and keep the rest (8.3)', () => {
    const base = { ...DEFAULT_TEMPLATE, id: 'land-test' } as Template;
    const plain = cityOf(base, 3);
    const wide = cityOf({ ...base, generators: { bridge: null, land: { river: 3, riverOuter: null, mountainR: null, mountainH: 2, mountainPush: null } } } as Template, 3);
    expect(wide.land.river).toBe(3);
    expect(wide.land.mountainH).toBe(2);
    if (plain.river && wide.river) expect(wide.river.halfWidth).toBeGreaterThan(plain.river.halfWidth);
    expect(plain.land.river).toBe(1);
  });

  it('street and rail values of the template reach the city (8.4)', () => {
    const base = { ...DEFAULT_TEMPLATE, id: 'road-test' } as Template;
    const plain = cityOf(base, 5);
    const edited = cityOf({ ...base, generators: { bridge: null, land: null, roads: { pitch: null, streetHalf: 0.3, sidewalk: 0.2 }, rail: { gauge: 0.04, tieSpacing: null } } } as Template, 5);
    expect(edited.streetHalf).toBe(0.3);
    expect(edited.sidewalk).toBe(0.2);
    expect(plain.streetHalf).toBe(STREET_HALF);
    expect(edited.rail).toEqual({ gauge: 0.04, tieSpacing: DEFAULT_RAIL.tieSpacing });
    expect(plain.rail).toEqual(DEFAULT_RAIL);
  });
});
