import { describe, expect, it } from 'vitest';
import { NEON_NOCTURNE } from '@/templates/default';
import type { Template } from '@/templates/generated';
import { STOCK_RECIPES } from '@/xr/shapes/stock-recipes';
import { engineObjects, templateObjects, totalUses } from './inventory-model';

const base = NEON_NOCTURNE as Template;

describe('templateObjects', () => {
  it('lists every kind once, with the usage counted', () => {
    const t = {
      ...base,
      mappings: [
        { ...base.mappings[0]!, spawn: 'tree' as const },
        { ...base.mappings[0]!, spawn: 'tree' as const },
      ],
      scenery: [{ kind: 'tree' as const, count: 5 }, { kind: 'bush' as const, count: 2 }],
      zones: [],
    } as Template;
    const objects = templateObjects(t);
    expect(objects.map((o) => o.kind).sort()).toEqual(['bush', 'tree']);
    const tree = objects.find((o) => o.kind === 'tree')!;
    expect(tree.usage).toEqual({ mappings: 2, scenery: 5, zones: 0 });
    expect(tree.role).toBe('flora');
    expect(tree.origin).toBe('builtin');
    expect(totalUses(tree)).toBe(7);
  });

  it('puts recipes first and keeps an unused recipe', () => {
    const recipe = { ...(base.recipes[0] ?? { schema: 'music-world.shape.v1', parts: [], nodes: [] }), name: 'lamp' } as Template['recipes'][number];
    const t = { ...base, recipes: [recipe], mappings: [{ ...base.mappings[0]!, spawn: 'bush' as const }], scenery: [], zones: [] } as Template;
    const objects = templateObjects(t);
    expect(objects[0]).toMatchObject({ kind: 'recipe:lamp', origin: 'recipe', recipeIndex: 0, name: 'lamp' });
    expect(objects[0]!.usage).toEqual({ mappings: 0, scenery: 0, zones: 0 });
    expect(objects.some((o) => o.kind === 'bush')).toBe(true);
  });

  it('is stable and pure', () => {
    const before = JSON.stringify(base);
    expect(templateObjects(base)).toEqual(templateObjects(base));
    expect(JSON.stringify(base)).toBe(before);
  });

  it('flags city kinds', () => {
    expect(templateObjects(base).find((o) => o.kind === 'building')?.cityKind).toBe('building');
  });
});

describe('engineObjects', () => {
  it('lists what a city builds around the objects: nine building variants, scaffold, crane, signals, streets, lakes, bridges', () => {
    const city = { ...base, mappings: [{ ...base.mappings[0]!, spawn: 'building' as const }] };
    const ids = engineObjects(city).map((o) => o.id);
    expect(ids.filter((id) => id.startsWith('building.'))).toHaveLength(9);
    for (const id of ['scaffold', 'crane', 'signals', 'streets', 'lakes', 'bridges']) expect(ids).toContain(id);
  });

  it('lists the patches of a reef, and nothing for an open world', () => {
    const open = { ...base, mappings: [{ ...base.mappings[0]!, spawn: 'cloud' as const }], scenery: [], recipes: [] };
    expect(engineObjects(open)).toEqual([]);
  });

  it('has a shape to draw for each building variant', () => {
    const city = { ...base, mappings: [{ ...base.mappings[0]!, spawn: 'building' as const }] };
    expect(engineObjects(city).filter((o) => o.id.startsWith('building.')).every((o) => typeof o.shape === 'number')).toBe(true);
  });

  it('says which objects can be edited as a recipe and which setting drives the others', () => {
    const city = { ...base, mappings: [{ ...base.mappings[0]!, spawn: 'building' as const }] };
    const list = engineObjects(city);
    expect(list.filter((o) => o.recipe !== null)).toHaveLength(14);
    expect(list.filter((o) => o.recipe === null).every((o) => o.control === 'terrain')).toBe(true);
  });
});

describe('transit engine objects', () => {
  it('lists the metro train and the cabin of a literal city with their recipes', () => {
    const ids = engineObjects(base).map((o) => o.id);
    expect(ids).toContain('train');
    expect(ids).toContain('cabin');
    expect(engineObjects(base).find((o) => o.id === 'train')!.recipe).toBe('train');
  });
});

describe('a customised builtin kind', () => {
  const withRecipe = (name: string): Template => ({ ...base, recipes: [...base.recipes, { ...STOCK_RECIPES.find((r) => r.name === 'cloud')!, name } as never] });

  it('is shown on its builtin kind, not as an object of its own', () => {
    const objects = templateObjects(withRecipe('kind_cloud'));
    expect(objects.some((o) => o.kind === 'recipe:kind_cloud')).toBe(false);
    const cloud = objects.find((o) => o.kind === 'cloud')!;
    expect(cloud.customised).toBe(true);
    expect(cloud.recipeIndex).toBe(base.recipes.length);
    expect(cloud.authored).toBe(false);
  });

  it('leaves any other recipe name alone', () => {
    const objects = templateObjects(withRecipe('kind_ghost'));
    expect(objects.some((o) => o.kind === 'recipe:kind_ghost')).toBe(true);
    expect(objects.every((o) => !o.customised)).toBe(true);
  });
});
