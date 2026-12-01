import type { Template } from '@/templates/generated';
import { triangleCount } from '@/xr/shapes/builtin-shapes';
import { buildRecipeGeometry, type ShapeRecipe } from '@/xr/shapes/recipe-builder';
import { recipeTriangles, type Recipe } from './recipe-model';
import { templateObjects } from './inventory-model';

/** Quest 3 budget (`tech.md`): fewer than 100 draw calls, one instanced mesh per shape kind. */
export const MAX_DRAW_CALLS = 100;
/** Draw calls that are not shape kinds: terrain, sky, staff, particles, shadows, links (estimate, I8c measured 58 in all). */
export const BASE_DRAW_CALLS = 12;

/** Triangles of the geometry the web builder really makes (booleans, bevels and extrusions included). */
export function liveTriangles(recipe: Recipe, palette: Template['palette']): number {
  if ((recipe.nodes ?? []).length === 0) return recipeTriangles(recipe);
  const geometry = buildRecipeGeometry(recipe as unknown as ShapeRecipe, palette);
  if (!geometry) return 0;
  const count = triangleCount(geometry);
  geometry.dispose();
  return count;
}

/** One instanced mesh per shape kind the template uses, plus the fixed world meshes. */
export function drawCallEstimate(template: Template): number {
  const used = templateObjects(template).filter((o) => o.usage.mappings + o.usage.scenery + o.usage.zones > 0).length;
  return BASE_DRAW_CALLS + used;
}

/** Live figures of the mesh being edited vertex by vertex: its own triangles and the recipe's total against the budget. */
export interface MeshBudget {
  readonly meshTriangles: number;
  readonly triangles: number;
  readonly max: number;
  /** A move is refused while the recipe is over its budget: editing never makes an over-budget recipe stay in the world. */
  readonly allowed: boolean;
}

export function meshBudget(recipe: Recipe, nodeId: string, palette: Template['palette']): MeshBudget {
  const node = (recipe.nodes ?? []).find((n) => n.id === nodeId);
  // the builder refuses a recipe over its budget (0 triangles), so the real count is taken with the largest budget there is
  const triangles = liveTriangles({ ...recipe, budget: { ...recipe.budget, maxTriangles: 2000 } }, palette);
  const max = recipe.budget.maxTriangles;
  return { meshTriangles: node ? meshTriangleCount(node) : 0, triangles, max, allowed: triangles <= max };
}

function meshTriangleCount(node: { mesh?: { indices: string } | null }): number {
  return node.mesh ? Math.floor((atob(node.mesh.indices).length) / 6) : 0;
}
