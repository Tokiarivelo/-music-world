import { describe, expect, it } from 'vitest';
import { NEON_NOCTURNE } from '@/templates/default';
import type { Template } from '@/templates/generated';
import { templateObjects } from './inventory-model';
import { BUILTIN_KINDS } from '../consts/template-editor.consts';
import { buildRecipeGeometry } from '@/xr/shapes/recipe-builder';
import { STOCK_RECIPES } from '@/xr/shapes/stock-recipes';
import { copyStockAsRecipe, objectPositions, recipeOf } from './object-source';

const t = NEON_NOCTURNE as Template;

describe('object-source', () => {
  it('finds the stock recipe of a builtin and builds its positions', () => {
    const building = templateObjects(t).find((o) => o.kind === 'building')!;
    expect(recipeOf(t, building)?.name).toBe('house');
    expect(objectPositions(t, building)!.length).toBeGreaterThan(0);
  });

  it('copies a stock recipe into the template with a fresh name', () => {
    const building = templateObjects(t).find((o) => o.kind === 'building')!;
    const once = copyStockAsRecipe(t, building)!;
    expect(once.kind).toBe('recipe:house');
    expect(once.template.recipes.at(-1)!.nodes.length).toBeGreaterThan(0);
    const twice = copyStockAsRecipe(once.template, building)!;
    expect(twice.kind).toBe('recipe:house_2');
    expect(t.recipes.some((r) => r.name === 'house')).toBe(false);
  });

  it('has nothing to copy for a kind without a stock recipe', () => {
    const cloud = { ...templateObjects(t)[0]!, kind: 'recipe:ghost' as const, recipeIndex: null };
    expect(copyStockAsRecipe(t, cloud)).toBeNull();
  });

  it('customise works for every builtin kind (5.6): a copy with parts and a mesh', () => {
    for (const kind of BUILTIN_KINDS) {
      const object = { ...templateObjects(t)[0]!, kind, recipeIndex: null };
      const copy = copyStockAsRecipe(t, object);
      expect(copy, kind).not.toBeNull();
      expect(copy!.template.recipes.at(-1)!.nodes.length, kind).toBeGreaterThan(0);
      expect(objectPositions(t, object)!.length, kind).toBeGreaterThan(0);
    }
  });

  it('has editable stock recipes for the metro train and the cable car cabin', () => {
    for (const name of ['train', 'cabin']) {
      const recipe = STOCK_RECIPES.find((r) => r.name === name);
      expect(recipe, name).toBeDefined();
      expect(buildRecipeGeometry(recipe!), name).not.toBeNull();
    }
  });

  it('customises a builtin as kind_<kind>, which the world draws, and only once', () => {
    const tree = { ...templateObjects(t)[0]!, kind: 'tree' as const, recipeIndex: null };
    const once = copyStockAsRecipe(t, tree)!;
    expect(once.kind).toBe('recipe:kind_tree');
    expect(copyStockAsRecipe(once.template, tree)!.template.recipes.length).toBe(once.template.recipes.length);
    expect(recipeOf(once.template, tree)?.name).toBe('kind_tree');
  });
});
