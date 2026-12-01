/**
 * Recipes of the template that replace the metro train and the cable car cabin (spec 13, task 8.5b). A recipe is
 * normalised (unit footprint, height 1); the city's own shape gives the real size, so the edited look is drawn at the
 * size and in the place of the built-in one.
 */
import { Box3, Vector3, type BufferGeometry } from 'three';
import { CABIN_RECIPE, RAIL_TIE_RECIPE, TRAIN_RECIPE } from '@/engine/city';
import type { PartPalette } from './node-builder';
import { buildRecipeGeometry, type ShapeRecipe } from './recipe-builder';
import { buildCabinGeometry, buildTrainGeometry } from './transit-geometry';

/** Stretches `geometry` onto the box of `reference` (same size, same centre on x / z, same base). Returns `geometry`. */
export function fitToReference(geometry: BufferGeometry, reference: BufferGeometry): BufferGeometry {
  const box = new Box3().setFromBufferAttribute(geometry.getAttribute('position') as never);
  const ref = new Box3().setFromBufferAttribute(reference.getAttribute('position') as never);
  const size = box.getSize(new Vector3());
  const want = ref.getSize(new Vector3());
  const at = box.getCenter(new Vector3());
  const to = ref.getCenter(new Vector3());
  geometry.translate(-at.x, -box.min.y, -at.z);
  geometry.scale(size.x > 1e-9 ? want.x / size.x : 1, size.y > 1e-9 ? want.y / size.y : 1, size.z > 1e-9 ? want.z / size.z : 1);
  geometry.translate(to.x, ref.min.y, to.z);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function fromRecipe(recipes: readonly ShapeRecipe[], name: string, reference: () => BufferGeometry, palette?: PartPalette): BufferGeometry | null {
  const recipe = recipes.find((r) => r.name === name);
  const geometry = recipe ? buildRecipeGeometry(recipe, palette) : null;
  if (!geometry) return null;
  const ref = reference();
  const fitted = fitToReference(geometry, ref);
  ref.dispose();
  return fitted;
}

/** The train of the template's `train` recipe, at the size of the built-in train; `null` when it has none. */
export const trainFromRecipe = (recipes: readonly ShapeRecipe[], palette?: PartPalette): BufferGeometry | null => fromRecipe(recipes, TRAIN_RECIPE, buildTrainGeometry, palette);

/** The cabin of the template's `cabin` recipe, hanging from the rope like the built-in one; `null` when it has none. */
export const cabinFromRecipe = (recipes: readonly ShapeRecipe[], palette?: PartPalette): BufferGeometry | null => fromRecipe(recipes, CABIN_RECIPE, buildCabinGeometry, palette);

/** The geometry of the template's recipe `name`, scaled to a unit footprint and height 1 on the ground (each instance scales it); `null` without it. */
export function unitFromRecipe(recipes: readonly ShapeRecipe[], name: string, palette?: PartPalette): BufferGeometry | null {
  const recipe = recipes.find((r) => r.name === name);
  const geometry = recipe ? buildRecipeGeometry(recipe, palette) : null;
  if (!geometry) return null;
  const box = new Box3().setFromBufferAttribute(geometry.getAttribute('position') as never);
  const size = box.getSize(new Vector3());
  const at = box.getCenter(new Vector3());
  geometry.translate(-at.x, -box.min.y, -at.z);
  geometry.scale(size.x > 1e-9 ? 1 / size.x : 1, size.y > 1e-9 ? 1 / size.y : 1, size.z > 1e-9 ? 1 / size.z : 1);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** The sleeper of the template's `rail_tie` recipe; `null` when it has none. */
export const tieFromRecipe = (recipes: readonly ShapeRecipe[], palette?: PartPalette): BufferGeometry | null => unitFromRecipe(recipes, RAIL_TIE_RECIPE, palette);
