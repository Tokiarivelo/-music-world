import { describe, expect, it } from 'vitest';
import { placedOf } from '@/features/map-creator';
import { NEON_NOCTURNE } from '@/templates/default';
import { catalogObjects } from './object-catalog';
import { placeKind } from './placed-edit';

const STOCK = catalogObjects().find((o) => o.group === 'stock')!;

describe('placeKind', () => {
  it('places a built-in shape with the chosen appear mode', () => {
    const r = placeKind(NEON_NOCTURNE, 'tree', 3, -2, { appear: 'notes' });
    expect(r.id).not.toBeNull();
    const o = placedOf(r.template).find((p) => p.id === r.id)!;
    expect(o).toMatchObject({ kind: 'tree', x: 3, z: -2, appear: 'notes' });
  });

  it('defaults to appearing at the start', () => {
    const r = placeKind(NEON_NOCTURNE, 'bush', 0, 0);
    expect(placedOf(r.template)[0]!.appear).toBe('start');
  });

  it('brings the recipe of a stock object along, once', () => {
    const first = placeKind(NEON_NOCTURNE, STOCK.kind, 1, 1);
    expect(first.id).not.toBeNull();
    expect(first.template.recipes.some((r) => `recipe:${r.name}` === STOCK.kind)).toBe(true);
    const second = placeKind(first.template, STOCK.kind, 2, 2);
    expect(second.template.recipes.filter((r) => `recipe:${r.name}` === STOCK.kind)).toHaveLength(1);
  });

  it('leaves the template alone for an unknown recipe', () => {
    const r = placeKind(NEON_NOCTURNE, 'recipe:does-not-exist', 0, 0);
    expect(r.id).toBeNull();
    expect(r.template).toBe(NEON_NOCTURNE);
  });
});
