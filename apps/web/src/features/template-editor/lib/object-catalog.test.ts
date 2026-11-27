import { describe, expect, it } from 'vitest';
import { TemplateSchema } from '@/templates/generated';
import { NEON_NOCTURNE } from '@/templates/default';
import { addObject, catalogObjects } from './object-catalog';

const find = (kind: string) => catalogObjects().find((o) => o.kind === kind)!;

describe('object catalog', () => {
  it('lists the built-in shapes, the stock recipes and the authored models, without duplicates', () => {
    const all = catalogObjects();
    const kinds = all.map((o) => o.kind);
    expect(new Set(kinds).size).toBe(kinds.length);
    for (const k of ['tree', 'airplane', 'recipe:billboard', 'recipe:road_sign', 'recipe:whale', 'recipe:dragon', 'recipe:village_cottage']) expect(kinds).toContain(k);
  });

  it('adds an object at the start as scenery and merges repeated adds', () => {
    const once = addObject(NEON_NOCTURNE, find('recipe:billboard'), { mode: 'start', count: 3 });
    expect(once.ok).toBe(true);
    if (!once.ok) return;
    expect(once.template.recipes.some((r) => r.name === 'billboard')).toBe(true);
    const twice = addObject(once.template, find('recipe:billboard'), { mode: 'start', count: 2 });
    if (!twice.ok) throw new Error('refused');
    expect(twice.template.scenery.filter((s) => s.kind === 'recipe:billboard')).toEqual([{ kind: 'recipe:billboard', count: 5 }]);
    expect(TemplateSchema.safeParse(twice.template).success).toBe(true);
  });

  it('adds a model by a stub recipe and a rule before the catch-all', () => {
    const withCatchAll = { ...NEON_NOCTURNE, mappings: [...NEON_NOCTURNE.mappings, { when: {}, spawn: 'bush' }] } as typeof NEON_NOCTURNE;
    const r = addObject(withCatchAll, find('recipe:whale'), { mode: 'notes', stem: 'vocals' });
    if (!r.ok) throw new Error('refused');
    expect(r.template.recipes.some((x) => x.name === 'whale')).toBe(true);
    const rules = r.template.mappings;
    const i = rules.findIndex((m) => m.spawn === 'recipe:whale');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(Object.keys(rules[rules.length - 1]!.when ?? {})).toHaveLength(0);
    expect(TemplateSchema.safeParse(r.template).success).toBe(true);
  });

  it('adds a built-in shape without a recipe', () => {
    const r = addObject(NEON_NOCTURNE, find('bicycle'), { mode: 'start', count: 2 });
    if (!r.ok) throw new Error('refused');
    expect(r.template.recipes).toEqual(NEON_NOCTURNE.recipes);
  });
});
