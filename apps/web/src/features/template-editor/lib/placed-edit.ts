import { placeObject, type PlacedAppear } from '@/features/map-creator';
import type { Template } from '@/templates/generated';
import { catalogObjects, recipeFor } from './object-catalog';
import { addRecipe } from './recipe-model';

/** Pure edits of the objects placed by hand (`layout.placed`) that need the editor's catalog. No React. */

export interface PlaceOptions {
  readonly appear?: PlacedAppear;
  readonly snap?: number;
}

/**
 * Puts an object of the catalog (or of the template) on the ground at (x, z). A stock or authored recipe the template
 * does not have yet is added first, so a dragged card always lands. `id` is null when nothing was placed (map full,
 * unknown kind, no room for another recipe) and the template is returned as it was.
 */
export function placeKind(template: Template, kind: string, x: number, z: number, options: PlaceOptions = {}): { template: Template; id: string | null } {
  let base = template;
  if (kind.startsWith('recipe:') && !base.recipes.some((r) => `recipe:${r.name}` === kind)) {
    const object = catalogObjects().find((o) => o.kind === kind);
    const recipe = object ? recipeFor(object) : null;
    if (!recipe) return { template, id: null };
    const withRecipe = addRecipe(base, recipe);
    if (withRecipe === base) return { template, id: null };
    base = withRecipe;
  }
  const placed = placeObject(base, kind, x, z, options);
  return placed.id === null ? { template, id: null } : placed;
}
