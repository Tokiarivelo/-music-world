/**
 * The town base. Every land template stands on the same base as Living City: streets in a grid, lots for the buildings,
 * gardens for the trees, parks for the monuments, built from the centre outwards by the music (`city.ts`). A template
 * puts its own objects on that base by classing them here: a cottage, a manor or a mushroom house is a *building*,
 * a spooky tree or a glow flower a *garden* piece, a crystal field a *monument*.
 *
 * Pure data and pure functions, no imports from the rest of the engine (roads and city both read it).
 */
import type { ShapeKind, WorldTemplate } from './types';

export type TownClass = 'building' | 'garden' | 'monument' | 'roadside';

/** Recipes that stand on a lot, a garden spot or in a park of the town base, by recipe name. */
export const TOWN_RECIPE_CLASS: Readonly<Record<string, TownClass>> = {
  // Sunlit Village
  village_cottage: 'building',
  village_tavern: 'building',
  village_chapel: 'building',
  village_windmill: 'building',
  village_well: 'garden',
  // Street and garden furniture (any polished town)
  park_bench: 'roadside',
  market_stall: 'garden',
  flower_planter: 'roadside',
  stone_fountain: 'monument',
  statue_of_liberty: 'monument',
  picket_fence: 'garden',
  village_gate: 'garden',
  rail_fence: 'garden',
  stone_wall: 'garden',
  boxwood_hedge: 'garden',
  // Haunted Hollow
  haunted_manor: 'building',
  spooky_tree: 'garden',
  jack_o_lantern: 'garden',
  gothic_tombstone: 'garden',
  witch_cauldron: 'garden',
  candle_cluster: 'garden',
  iron_gate: 'garden',
  // Enchanted Realm
  castle: 'building',
  wizard_tower: 'building',
  mushroom_house: 'building',
  giant_mushroom: 'garden',
  magic_tree: 'garden',
  glow_flower: 'garden',
  crystal_cluster: 'monument',
  // Street furniture: stands on the sidewalk, facing the road (`city.roadside`).
  billboard: 'roadside',
  road_sign: 'roadside',
  street_sign: 'roadside',
  // City adverts (`scripts/blender/build_ads.py`): a giant LED screen, a hologram kiosk, a Morris column.
  led_screen: 'roadside',
  hologram: 'roadside',
  ad_column: 'roadside',
};

/** The town class of a kind (`recipe:<name>` only), or null. */
export function townClassOf(kind: ShapeKind): TownClass | null {
  return kind.startsWith('recipe:') ? (TOWN_RECIPE_CLASS[kind.slice('recipe:'.length)] ?? null) : null;
}

/** Every kind a template can put in the world: its rules, its scenery and its recipes. */
function kindsOf(template: Pick<WorldTemplate, 'mappings' | 'scenery' | 'recipes'>): ShapeKind[] {
  return [
    ...(template.mappings ?? []).map((m) => m.spawn),
    ...(template.scenery ?? []).map((s) => s.kind),
    ...(template.recipes ?? []).map((r) => `recipe:${r.name}`),
  ];
}

/**
 * A literal city: a rule makes `building`, so notes become towers, cars and traffic (Living City). The default plate
 * template is not one: its buildings and spikes stand in its own zones on the plate (city on the left of the reference
 * image), not on a town grid that would cover the whole plate.
 */
export function templateIsCity(template: Pick<WorldTemplate, 'mappings'> & Partial<Pick<WorldTemplate, 'id'>>): boolean {
  if (template.id !== undefined && templateKeepsPlate({ id: template.id })) return false;
  return (template.mappings ?? []).some((m) => m.spawn === 'building');
}

/** Does the template stand on the town base: a literal city, or buildings of its own (a village, a manor, a realm)? */
export function templateHasTown(template: Pick<WorldTemplate, 'mappings' | 'scenery' | 'recipes'>): boolean {
  return templateIsCity(template) || kindsOf(template).some((k) => townClassOf(k) === 'building');
}

/**
 * Footprint and height of a recipe in the town: a recipe is drawn for a 14 m plate (a cottage is 1.15 m wide); a lot of a
 * town (`TOWN_CELLS` per block) is 0.8 m, so recipes shrink to fit it and keep their proportions.
 */
export const TOWN_RECIPE_SCALE = 0.98;
/** Widest a recipe can be in the town, per class (a lot, a garden spot, a park); a recipe with no class (a ghost, a dragon) is capped like a garden piece. */
export const TOWN_MAX_FOOTPRINT: Readonly<Record<TownClass | 'free', number>> = { building: 0.64, garden: 0.8, monument: 0.92, roadside: 0.56, free: 0.68 };

/** Kinds that move or fly by themselves (clouds, traffic, dragons, ghosts): they keep their own motion and zone, not a patch. */
const NOT_GROUNDED: ReadonlySet<string> = new Set(['cloud', 'car', 'bicycle', 'airplane', 'recipe:dragon', 'recipe:halloween_ghost']);
/** Recipes the town draws itself (`building_<variant>`, `site_*`, `signal_pole`): not objects to place. */
const ENGINE_RECIPE = /^recipe:(building_|site_|signal_pole|zoo_|elephant$|giraffe$|zebra$|lion$)/;

/**
 * The objects of a template that stand where the music puts them: what the open plan (any world that is not a town or
 * a reef: a sky of floating islands, a space of planets, an air show) lays out in patches over the whole world.
 */
export function groundedKindsOf(template: Pick<WorldTemplate, 'mappings' | 'scenery' | 'recipes' | 'zones'>): ShapeKind[] {
  // A kind the author gave a zone to stays in its zone: the base only lays out what the template left free.
  const zoned = new Set((template.zones ?? []).map((z) => z.kind));
  return [...new Set(kindsOf(template))].filter((k) => !NOT_GROUNDED.has(k) && !ENGINE_RECIPE.test(k) && !zoned.has(k));
}

/** The default template keeps its plate: the square dark plate with glowing cracks is the look of the reference image. */
export const PLATE_TEMPLATE_ID = 'neon-nocturne';

/**
 * Does the world stand on a plate? Only the default template does. Every other world stands on the ground of its
 * environment, which runs to the horizon (with the hills and the objects of the horizon), not on a slab.
 */
export function templateKeepsPlate(template: Pick<WorldTemplate, 'id'>): boolean {
  return template.id === PLATE_TEMPLATE_ID;
}

/** Lots per block side: a literal city packs 4 small lots per side (`city.ts`), a town 2 lots twice as wide. */
export const TOWN_CELLS = 2;
/** How much bigger the built-in trees and bushes are in a town than in a literal city, to stand next to its houses. */
export const TOWN_GARDEN_GROW = 1.35;

/** Size factor of the built-in garden pieces (trees, bushes) of a template: 1 in a literal city, `TOWN_GARDEN_GROW` in a town. */
export function gardenGrowOf(template: Pick<WorldTemplate, 'mappings'>): number {
  return templateIsCity(template) ? 1 : TOWN_GARDEN_GROW;
}
