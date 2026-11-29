import { STOCK_RECIPES } from '@/xr/shapes/stock-recipes';
import { MODELS } from '@/xr/shapes/model-catalog';
import type { Template } from '@/templates/generated';
import { BUILTIN_KINDS, MAX_RULES, STEMS } from '../consts/template-editor.consts';
import { MAX_RECIPES } from '../consts/recipe.consts';
import { addRecipe } from './recipe-model';

/**
 * Every object the project can put in a world, to add to any template: the built-in shapes, the authored 3D models
 * (animals, plants, buildings, props) and the stock recipes (houses, cars, street furniture). Pure, no React.
 */
type Recipe = Template['recipes'][number];
type Kind = Template['mappings'][number]['spawn'];
export type Stem = (typeof STEMS)[number];

export type CatalogGroup = 'builtin' | 'model' | 'stock';

export interface CatalogObject {
  readonly kind: Kind;
  /** Display name for a recipe (`whale`), the kind for a built-in shape. */
  readonly name: string;
  readonly group: CatalogGroup;
  /** An authored 3D model draws it (instead of the recipe, which is then only its footprint and height). */
  readonly authored: boolean;
}

/** Most objects one scenery line can hold (`SceneryItem.count`), and the total a template can stand (`MAX_SCENERY_TOTAL`). */
export const MAX_SCENERY_COUNT = 60;
export const MAX_SCENERY_TOTAL = 400;
export const MAX_SCENERY_ITEMS = 24;

const recipeName = (kind: string): string => kind.slice('recipe:'.length);

/** The whole catalog, built-ins first, then stock recipes, then the authored models, each group by name. */
export function catalogObjects(): CatalogObject[] {
  const builtin = BUILTIN_KINDS.map((kind): CatalogObject => ({ kind, name: kind, group: 'builtin', authored: kind in MODELS }));
  const stock = STOCK_RECIPES.map((r): CatalogObject => ({ kind: `recipe:${r.name}`, name: r.name, group: 'stock', authored: false }));
  const stockNames = new Set(stock.map((o) => o.kind));
  const models = Object.keys(MODELS)
    .filter((k) => k.startsWith('recipe:') && !stockNames.has(k))
    .map((kind): CatalogObject => ({ kind, name: recipeName(kind), group: 'model', authored: true }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return [...builtin, ...stock.sort((a, b) => a.name.localeCompare(b.name)), ...models];
}

/** A plain box that gives an authored model its place in the template: the 3D model replaces it where it is drawn. */
export function modelStub(name: string): Recipe {
  return {
    name,
    parts: [{ op: 'box', width: 0.8, depth: 0.8, height: 0.8, y: 0 }],
    budget: { maxTriangles: 400 },
    footprint: 1,
    heightScale: 1,
  } as unknown as Recipe;
}

/** The recipe a template needs for an object: the stock recipe, or the stub of an authored model; `null` for a built-in. */
export function recipeFor(object: CatalogObject): Recipe | null {
  if (!object.kind.startsWith('recipe:')) return null;
  const stock = STOCK_RECIPES.find((r) => r.name === object.name);
  return (stock as unknown as Recipe | undefined) ?? modelStub(object.name);
}

export type AddMode = { readonly mode: 'start'; readonly count: number } | { readonly mode: 'notes'; readonly stem: Stem | null };

export type AddResult = { readonly ok: true; readonly template: Template } | { readonly ok: false; readonly reason: 'recipes' | 'rules' | 'scenery' };

/**
 * Adds an object to a template. `start`: it stands in the world before the first note (scenery, placed from the seed).
 * `notes`: a rule makes the notes of a stem (or every note left, for `null`) spawn it, placed by the music. A recipe object
 * brings its recipe along. Refuses when the template is out of recipes, rules or scenery room.
 */
export function addObject(template: Template, object: CatalogObject, how: AddMode): AddResult {
  let next = template;
  const recipe = recipeFor(object);
  if (recipe && !next.recipes.some((r) => r.name === recipe.name)) {
    if (next.recipes.length >= MAX_RECIPES) return { ok: false, reason: 'recipes' };
    next = addRecipe(next, recipe);
  }
  if (how.mode === 'start') {
    const total = next.scenery.reduce((n, s) => n + s.count, 0);
    const existing = next.scenery.findIndex((s) => s.kind === object.kind);
    if (existing < 0 && next.scenery.length >= MAX_SCENERY_ITEMS) return { ok: false, reason: 'scenery' };
    const room = Math.min(how.count, MAX_SCENERY_TOTAL - total, MAX_SCENERY_COUNT - (existing >= 0 ? next.scenery[existing]!.count : 0));
    if (room < 1) return { ok: false, reason: 'scenery' };
    const scenery =
      existing >= 0
        ? next.scenery.map((s, i) => (i === existing ? { ...s, count: s.count + room } : s))
        : [...next.scenery, { kind: object.kind, count: room }];
    return { ok: true, template: { ...next, scenery } };
  }
  if (next.mappings.length >= MAX_RULES) return { ok: false, reason: 'rules' };
  const rule = { when: how.stem ? { stem: how.stem } : {}, spawn: object.kind, heightFrom: 'velocity' } as Template['mappings'][number];
  // First match wins: the new rule goes before the catch-all rule (the one with no condition), which must stay last.
  const catchAll = next.mappings.findIndex((m) => Object.keys(m.when ?? {}).length === 0);
  const at = catchAll >= 0 ? catchAll : next.mappings.length;
  return { ok: true, template: { ...next, mappings: [...next.mappings.slice(0, at), rule, ...next.mappings.slice(at)] } };
}
