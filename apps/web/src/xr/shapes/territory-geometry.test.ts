import { describe, expect, it } from 'vitest';
import { buildCity } from '@/engine/city';
import { buildTerritory, exitsOf, isDesertLook } from './territory-geometry';

const city = buildCity(7, 42);
const look = { terrain: '#3f7d3a', background: '#0b1a12' };

describe('territory', () => {
  it('is deterministic and finite', () => {
    const a = buildTerritory(city, 7, look);
    const b = buildTerritory(city, 7, look);
    expect(Array.from(a.geometry.getAttribute('position').array)).toEqual(Array.from(b.geometry.getAttribute('position').array));
    expect(a.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
    expect(a.outer).toBeGreaterThan(city.half);
  });

  it('lets the main streets leave the town both ways, with a gate sign each way', () => {
    const exits = exitsOf(city);
    expect(exits.length).toBeGreaterThanOrEqual(8);
    const t = buildTerritory(city, 7, look);
    expect(t.signs.filter((s) => s.text === 'SAFE TRAVELS').length).toBe(4);
    expect(t.signs.filter((s) => s.text === 'WELCOME').length).toBe(4);
  });

  it('tells a dry palette from a green one', () => {
    expect(isDesertLook('#d9a441')).toBe(true);
    expect(isDesertLook('#3f7d3a')).toBe(false);
  });
});
