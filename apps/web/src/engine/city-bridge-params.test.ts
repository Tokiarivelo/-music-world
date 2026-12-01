import { describe, expect, it } from 'vitest';
import type { Template } from '@/templates/generated';
import { bridgeSpecOf, cityOf, STREET_HALF } from './city';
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
});
