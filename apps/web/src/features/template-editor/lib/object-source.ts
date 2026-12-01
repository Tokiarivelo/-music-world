import { MAX_RECIPES } from '../consts/recipe.consts';
import { addNode } from './node-model';
import { addRecipe, freshRecipeName, removeRecipe } from './recipe-model';
import type { ShapeKind } from '@/engine/types';
import { buildShapeGeometry, kindRecipe, kindRecipeName } from '@/xr/shapes/builtin-shapes';
import { bakeToMesh, type BakeResult } from '@/xr/shapes/mesh-bake';
import { buildRecipeGeometry, type ShapeRecipe } from '@/xr/shapes/recipe-builder';
import { STOCK_RECIPES } from '@/xr/shapes/stock-recipes';
import type { Template } from '@/templates/generated';
import type { InventoryObject } from './inventory-model';

/** Stock recipe that stands for a runtime builtin kind in the editor. */
const STOCK_OF: Readonly<Record<string, string>> = {
  building: 'house', tree: 'tree', conifer: 'conifer', car: 'car', spike: 'spike', crystal: 'crystal', cluster: 'cluster', cloud: 'cloud',
  bush: 'bush', bicycle: 'bicycle', airplane: 'airplane', terrain_ridge: 'terrain_ridge',
};

/** The editable recipe of an inventory object: its own recipe, or the stock copy of a builtin; null when none. */
export function recipeOf(template: Template, object: InventoryObject): ShapeRecipe | null {
  if (object.recipeIndex !== null) return (template.recipes[object.recipeIndex] as ShapeRecipe | undefined) ?? null;
  const own = kindRecipe(template.recipes as ShapeRecipe[], object.kind);
  if (own) return own; // the customised copy, which the world draws
  const stock = STOCK_OF[object.kind];
  return stock ? (STOCK_RECIPES.find((r) => r.name === stock) ?? null) : null;
}

/** Triangle positions (non-indexed) and part tints of the object, or null when it has no editable shape. */
export function objectMesh(template: Template, object: InventoryObject): { positions: ArrayLike<number>; colors?: ArrayLike<number> } | null {
  const recipe = recipeOf(template, object);
  const geometry = recipe ? buildRecipeGeometry(recipe, template.palette) : null;
  if (!geometry) return null;
  const positions = geometry.getAttribute('position').array;
  const colors = geometry.hasAttribute('color') ? geometry.getAttribute('color').array : undefined;
  geometry.dispose();
  return { positions, colors };
}

/** Triangle positions (non-indexed) of the object, or null when it has no editable shape. */
export function objectPositions(template: Template, object: InventoryObject): ArrayLike<number> | null {
  return objectMesh(template, object)?.positions ?? null;
}

/** Adds the stock copy of a builtin object as a recipe of the template; returns its new kind, or null when not possible. */
export function copyStockAsRecipe(template: Template, object: InventoryObject): { template: Template; kind: string } | null {
  const stock = object.recipeIndex === null ? recipeOf(template, object) : null;
  if (!stock) return null;
  // A builtin kind (not the city's buildings) is customised under `kind_<kind>`: the world draws that recipe instead of the built-in shape.
  const replaces = object.recipeIndex === null && object.kind !== 'building' && !object.kind.startsWith('recipe:') ? kindRecipeName(object.kind) : null;
  if (replaces && template.recipes.some((r) => r.name === replaces)) return { template, kind: object.kind };
  if (template.recipes.length >= MAX_RECIPES) return null;
  if (replaces) return { template: addRecipe(template, { ...structuredClone(stock), name: replaces } as Template['recipes'][number]), kind: object.kind }; // the recipe is shown on the builtin kind it stands in for
  const name = freshRecipeName(template.recipes.map((r) => r.name), stock.name);
  const copy = { ...structuredClone(stock), name } as Template['recipes'][number];
  return { template: addRecipe(template, copy), kind: `recipe:${name}` };
}

/** Builtin kinds the engine draws from a generator (not the city's buildings, not a recipe): the ones that can be baked to a mesh. */
export function isGeneratorKind(object: InventoryObject): boolean {
  return object.recipeIndex === null && object.kind !== 'building' && !object.kind.startsWith('recipe:') && STOCK_OF[object.kind] !== undefined;
}

export type MeshCopy = { ok: true; template: Template; kind: string; triangles: number } | { ok: false; reason: Exclude<BakeResult, { ok: true }>['reason'] | 'not-a-generator' | 'too-many-recipes' };

/**
 * Bakes the built-in shape of a generator kind into one `mesh` node and stores it as the template's `kind_<kind>` recipe, which
 * the world then draws in place of the generator. Refused (the template is unchanged) when the shape does not fit the limits.
 */
export function copyBuiltinAsMesh(template: Template, object: InventoryObject): MeshCopy {
  if (!isGeneratorKind(object)) return { ok: false, reason: 'not-a-generator' };
  const name = kindRecipeName(object.kind);
  if (template.recipes.some((r) => r.name === name)) return { ok: true, template, kind: object.kind, triangles: 0 };
  if (template.recipes.length >= MAX_RECIPES) return { ok: false, reason: 'too-many-recipes' };
  const geometry = buildShapeGeometry(object.kind as ShapeKind, [], template.palette);
  const baked = bakeToMesh(geometry);
  geometry.dispose();
  if (!baked.ok) return baked;
  const [base] = addNode([], 'mesh', null);
  const node = { ...base!, id: 'mesh', name: 'Mesh', size: { x: 1, y: 1, z: 1 }, mesh: baked.mesh };
  const recipe = { ...structuredClone(STOCK_RECIPES[0]!), name, nodes: [node], parts: [], variants: [], model: null, budget: { maxTriangles: Math.min(2000, Math.max(50, Math.ceil(baked.triangles / 50) * 50)) } } as unknown as Template['recipes'][number];
  return { ok: true, template: addRecipe(template, recipe), kind: object.kind, triangles: baked.triangles };
}

/** Drops the customised `kind_<kind>` recipe of a builtin kind: the world draws the generator again. Unchanged when there is none. */
export function resetBuiltinKind(template: Template, kind: string): Template {
  const index = template.recipes.findIndex((r) => r.name === kindRecipeName(kind));
  return index < 0 ? template : removeRecipe(template, index);
}
