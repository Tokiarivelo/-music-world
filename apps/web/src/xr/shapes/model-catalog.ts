/**
 * Authored models (I21, rebuilt in Blender in I24 by `scripts/blender/build_models.py`): GLB files in `public/models`
 * (see its LICENSE.md) that replace the procedural shapes of
 * `object-shapes.ts` / the director's recipes in templates whose `fx.material` is `polished`. Each file is one mesh with
 * its colors baked into vertex colors, so a kind keeps one geometry, one material and one InstancedMesh. The procedural
 * shape is drawn until the file has loaded, and stays if it cannot load. The LLM never sees these files: it only picks
 * kind names (data).
 */
import { BufferGeometry, Matrix4 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadModelParts } from './model-parts';

export interface ModelSpec {
  /** File name in `/models` without extension. */
  readonly file: string;
  /** Axis the model's length runs along: the model is turned so it runs along +x (a car drives toward +x). */
  readonly forward: 'x' | 'z';
  /** Turn the model around (its nose points to the negative side of `forward`). */
  readonly flip?: boolean;
  /** Painted in the colours of the real thing (ocean life): the palette only tints it slightly instead of recolouring it. */
  readonly natural?: boolean;
  /** Scale on top of the footprint (a castle must tower over the village though recipes stop at a 1.5 footprint). */
  readonly scale?: number;
}

/** Kind (`tree`, `recipe:shark`…) to model. Kinds not listed keep their procedural shape. */
export const MODELS: Readonly<Record<string, ModelSpec>> = {
  // Real tree species (`scripts/blender/build_trees.py`), painted in their own colours. `scale` is the crown width relative to
  // the London plane (`tree`), so an oak is broad, a birch slim and a poplar a narrow column at the same footprint.
  tree: { file: 'tree', forward: 'x', natural: true },
  tree_oak: { file: 'tree_oak', forward: 'x', natural: true, scale: 1.45 },
  tree_linden: { file: 'tree_linden', forward: 'x', natural: true, scale: 0.93 },
  tree_birch: { file: 'tree_birch', forward: 'x', natural: true, scale: 0.68 },
  tree_poplar: { file: 'tree_poplar', forward: 'x', natural: true, scale: 0.43 },
  tree_willow: { file: 'tree_willow', forward: 'x', natural: true, scale: 1.3 },
  conifer: { file: 'conifer', forward: 'x', natural: true },
  conifer_pine: { file: 'conifer_pine', forward: 'x', natural: true, scale: 1.15 },
  bush: { file: 'bush', forward: 'x' },
  cloud: { file: 'cloud', forward: 'x' },
  car: { file: 'car', forward: 'z' },
  car_sedan: { file: 'car_sedan', forward: 'z' },
  car_suv: { file: 'car_suv', forward: 'z' },
  car_city: { file: 'car_city', forward: 'z' },
  bicycle: { file: 'bicycle', forward: 'x' },
  airplane: { file: 'airplane', forward: 'x', natural: true }, // its own airline livery (raw colours, `build_models.py`), not the palette
  // Ocean life (I37, `scripts/blender/build_ocean.py`): used by polished templates that define a recipe of that name.
  'recipe:whale': { file: 'whale', forward: 'x', natural: true },
  'recipe:shark': { file: 'shark', forward: 'x', natural: true },
  'recipe:dolphin': { file: 'dolphin', forward: 'x', natural: true },
  'recipe:manta_ray': { file: 'manta_ray', forward: 'x', natural: true },
  'recipe:sea_turtle': { file: 'sea_turtle', forward: 'x', natural: true },
  'recipe:jellyfish': { file: 'jellyfish', forward: 'x', natural: true },
  'recipe:octopus': { file: 'octopus', forward: 'x', natural: true },
  'recipe:seahorse': { file: 'seahorse', forward: 'x', natural: true },
  'recipe:clownfish': { file: 'clownfish', forward: 'x', natural: true },
  'recipe:fish_school': { file: 'fish_school', forward: 'x', natural: true },
  'recipe:pufferfish': { file: 'pufferfish', forward: 'x', natural: true },
  'recipe:kelp': { file: 'kelp', forward: 'x', natural: true },
  'recipe:seagrass': { file: 'seagrass', forward: 'x', natural: true },
  'recipe:staghorn_coral': { file: 'staghorn_coral', forward: 'x', natural: true },
  'recipe:brain_coral': { file: 'brain_coral', forward: 'x', natural: true },
  'recipe:coral_fan': { file: 'coral_fan', forward: 'x', natural: true },
  'recipe:tube_sponge': { file: 'tube_sponge', forward: 'x', natural: true },
  'recipe:sea_anemone': { file: 'sea_anemone', forward: 'x', natural: true },
  'recipe:starfish': { file: 'starfish', forward: 'x', natural: true },
  'recipe:sea_urchin': { file: 'sea_urchin', forward: 'x', natural: true },
  'recipe:crab': { file: 'crab', forward: 'x', natural: true },
  'recipe:seashell': { file: 'seashell', forward: 'x', natural: true },
  'recipe:shipwreck': { file: 'shipwreck', forward: 'x', natural: true },
  // Enchanted Realm (I40, `scripts/blender/build_fantasy.py`): used by polished templates that define a recipe of that name.
  'recipe:castle': { file: 'castle', forward: 'x', natural: true, scale: 2.4 },
  // New York Skyline (`scripts/blender/build_city.py`): the monument of the park.
  'recipe:statue_of_liberty': { file: 'statue_of_liberty', forward: 'x', natural: true, scale: 1.4 },
  'recipe:wizard_tower': { file: 'wizard_tower', forward: 'x', natural: true },
  'recipe:mushroom_house': { file: 'mushroom_house', forward: 'x', natural: true },
  'recipe:giant_mushroom': { file: 'giant_mushroom', forward: 'x', natural: true },
  'recipe:crystal_cluster': { file: 'crystal_cluster', forward: 'x', natural: true },
  'recipe:magic_tree': { file: 'magic_tree', forward: 'x', natural: true },
  'recipe:dragon': { file: 'dragon', forward: 'x', natural: true, scale: 1.5 },
  'recipe:glow_flower': { file: 'glow_flower', forward: 'x', natural: true },
  // Realistic village (`scripts/blender/build_village.py`): used by polished village templates.
  'recipe:village_cottage': { file: 'village_cottage', forward: 'x', natural: true },
  'recipe:village_tavern': { file: 'village_tavern', forward: 'x', natural: true, scale: 1.15 },
  'recipe:village_chapel': { file: 'village_chapel', forward: 'x', natural: true, scale: 1.35 },
  'recipe:village_windmill': { file: 'village_windmill', forward: 'x', natural: true, scale: 1.4 },
  'recipe:village_well': { file: 'village_well', forward: 'x', natural: true, scale: 0.7 },
  // Zoo (`scripts/blender/build_zoo.py`): the zoo block of a town.
  'recipe:zoo_gate': { file: 'zoo_gate', forward: 'x', natural: true },
  'recipe:elephant': { file: 'elephant', forward: 'x', natural: true },
  'recipe:giraffe': { file: 'giraffe', forward: 'x', natural: true },
  'recipe:zebra': { file: 'zebra', forward: 'x', natural: true },
  'recipe:lion': { file: 'lion', forward: 'x', natural: true },
  // Funfair (`scripts/blender/build_funfair.py`): the amusement park block of a city with an urban norm.
  'recipe:fair_gate': { file: 'fair_gate', forward: 'x', natural: true },
  'recipe:fair_ferris_frame': { file: 'fair_ferris_frame', forward: 'x', natural: true },
  'recipe:fair_ferris_wheel': { file: 'fair_ferris_wheel', forward: 'x', natural: true },
  'recipe:fair_ferris_gondola': { file: 'fair_ferris_gondola', forward: 'x', natural: true },
  'recipe:fair_carousel': { file: 'fair_carousel', forward: 'x', natural: true },
  'recipe:fair_coaster': { file: 'fair_coaster', forward: 'x', natural: true },
  'recipe:fair_drop_tower': { file: 'fair_drop_tower', forward: 'x', natural: true },
  'recipe:fair_drop_seats': { file: 'fair_drop_seats', forward: 'x', natural: true },
  'recipe:fair_big_top': { file: 'fair_big_top', forward: 'x', natural: true },
  // Transit (`scripts/blender/build_transit.py`): the metro cars and the cable car cabin of a town or city.
  'recipe:metro_head': { file: 'metro_head', forward: 'x', natural: true },
  'recipe:metro_car': { file: 'metro_car', forward: 'x', natural: true },
  'recipe:cable_cabin': { file: 'cable_cabin', forward: 'x', natural: true },
  // Tour-line pods (`scripts/blender/build_tour.py`): the vehicles of a world without a town (V01 ride view).
  'recipe:tour_sub': { file: 'tour_sub', forward: 'x', natural: true },
  'recipe:tour_bathy': { file: 'tour_bathy', forward: 'x', natural: true },
  'recipe:tour_zeppelin': { file: 'tour_zeppelin', forward: 'x', natural: true },
  'recipe:tour_saucer': { file: 'tour_saucer', forward: 'x', natural: true },
  // Town props (`scripts/blender/build_town_props.py`): street and garden furniture of every polished town.
  'recipe:park_bench': { file: 'park_bench', forward: 'x', natural: true, scale: 0.24 },
  'recipe:stone_fountain': { file: 'stone_fountain', forward: 'x', natural: true },
  'recipe:market_stall': { file: 'market_stall', forward: 'x', natural: true, scale: 0.32 },
  'recipe:picket_fence': { file: 'picket_fence', forward: 'x', natural: true },
  'recipe:village_gate': { file: 'village_gate', forward: 'x', natural: true },
  'recipe:rail_fence': { file: 'rail_fence', forward: 'x', natural: true },
  'recipe:stone_wall': { file: 'stone_wall', forward: 'x', natural: true },
  'recipe:boxwood_hedge': { file: 'boxwood_hedge', forward: 'x', natural: true },
  'recipe:flower_planter': { file: 'flower_planter', forward: 'x', natural: true, scale: 0.16 },
  // City adverts (`scripts/blender/build_ads.py`): their screens and holograms are animated by `AD_KINDS` (`polished-materials.ts`).
  'recipe:led_screen': { file: 'ad_led_screen', forward: 'x', natural: true },
  'recipe:hologram': { file: 'ad_hologram', forward: 'x', natural: true },
  'recipe:ad_column': { file: 'ad_column', forward: 'x', natural: true, scale: 0.5 },
  // Street furniture of the cities (`build_ads.py`): printed billboards, road signs, street signs, each with variants
  // (`MODEL_VARIANTS`), scaled to their real size against the cars (a 60 cm sign, a 12 m billboard).
  'recipe:billboard': { file: 'ad_billboard', forward: 'x', natural: true },
  'recipe:road_sign': { file: 'road_sign', forward: 'x', natural: true, scale: 0.12 },
  'recipe:street_sign': { file: 'street_sign', forward: 'x', natural: true, scale: 0.1 },
  ad_billboard_travel: { file: 'ad_billboard_travel', forward: 'x', natural: true },
  ad_billboard_car: { file: 'ad_billboard_car', forward: 'x', natural: true },
  road_sign_no_entry: { file: 'road_sign_no_entry', forward: 'x', natural: true, scale: 0.12 },
  road_sign_parking: { file: 'road_sign_parking', forward: 'x', natural: true, scale: 0.12 },
  street_sign_bus: { file: 'street_sign_bus', forward: 'x', natural: true, scale: 0.1 },
  street_sign_crossing: { file: 'street_sign_crossing', forward: 'x', natural: true, scale: 0.1 },
  // Halloween (`scripts/blender/build_halloween.py`): used by polished Halloween templates.
  'recipe:jack_o_lantern': { file: 'jack_o_lantern', forward: 'x', natural: true },
  'recipe:haunted_manor': { file: 'haunted_manor', forward: 'x', natural: true, scale: 1.25 },
  'recipe:halloween_ghost': { file: 'halloween_ghost', forward: 'x', natural: true },
  'recipe:halloween_monster': { file: 'halloween_monster', forward: 'x', natural: true },
  'recipe:spooky_tree': { file: 'spooky_tree', forward: 'x', natural: true },
  'recipe:gothic_tombstone': { file: 'gothic_tombstone', forward: 'x', natural: true },
  'recipe:witch_cauldron': { file: 'witch_cauldron', forward: 'x', natural: true },
  'recipe:candle_cluster': { file: 'candle_cluster', forward: 'x', natural: true, scale: 0.45 },
  'recipe:iron_gate': { file: 'iron_gate', forward: 'x', natural: true },
};

/**
 * Body variants of a kind: instance slot `s` wears the model `[kind, ...variants][s % (1 + variants.length)]`, each variant
 * being its own InstancedMesh (one more draw call per variant, same material). Cars: hatchback (Golf), saloon (Corolla), SUV (RAV4), city car (Fiat 500), from `build_cars.py`.
 */
export const MODEL_VARIANTS: Readonly<Record<string, readonly string[]>> = {
  car: ['car_sedan', 'car_suv', 'car_city'],
  tree: ['tree_oak', 'tree_linden', 'tree_birch', 'tree_poplar', 'tree_willow'],
  conifer: ['conifer_pine'],
  'recipe:billboard': ['ad_billboard_travel', 'ad_billboard_car'],
  'recipe:road_sign': ['road_sign_no_entry', 'road_sign_parking'],
  'recipe:street_sign': ['street_sign_bus', 'street_sign_crossing'],
};

export function variantOf(kind: string, slot: number): number {
  const n = 1 + (MODEL_VARIANTS[kind]?.length ?? 0);
  return n === 1 ? 0 : ((slot % n) + n) % n;
}

/** Models painted in natural colours (see `ModelSpec.natural`). */
export function isNaturalModel(kind: string): boolean {
  return MODELS[kind]?.natural === true;
}

export function hasModel(kind: string): boolean {
  return kind in MODELS;
}

/**
 * Fits a model in the instance frame: base at y = 0, centred on x / z, length along +x, uniform scale so its longest
 * horizontal side is 1 (the instance scale then gives `footprint` metres) and its height keeps the model's own
 * proportions given the instance height `nominalHeight` (`footprint / nominalHeight` compensates the non-uniform scale).
 */
export function fitModel(
  geometry: BufferGeometry,
  spec: Pick<ModelSpec, 'forward' | 'flip' | 'scale'>,
  footprint: number,
  nominalHeight: number,
): BufferGeometry {
  const g = geometry.clone().applyMatrix4(fitMatrix(geometry, spec, footprint, nominalHeight));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** The transform `fitModel` applies to `geometry`, so a point of the model (an anchor) can follow it. */
export function fitMatrix(
  geometry: BufferGeometry,
  spec: Pick<ModelSpec, 'forward' | 'flip' | 'scale'>,
  footprint: number,
  nominalHeight: number,
): Matrix4 {
  const turn = new Matrix4();
  if (spec.forward === 'z') turn.premultiply(new Matrix4().makeRotationY(Math.PI / 2));
  if (spec.flip) turn.premultiply(new Matrix4().makeRotationY(Math.PI));
  const turned = geometry.clone().applyMatrix4(turn);
  turned.computeBoundingBox();
  const box = turned.boundingBox!;
  turned.dispose();
  const side = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  const k = spec.scale ?? 1;
  return new Matrix4()
    .makeScale(k / side, (k * footprint) / (side * nominalHeight), k / side)
    .multiply(new Matrix4().makeTranslation(-(box.max.x + box.min.x) / 2, -box.min.y, -(box.max.z + box.min.z) / 2))
    .multiply(turn);
}

/**
 * Authored models of the city building variants (`scripts/blender/build_city.py`), by index in `BUILDING_VARIANTS`. A
 * variant is a unit box (x, z in -0.5..0.5, y in 0..1) that the instance scale stretches to its footprint and height.
 */
export const BUILDING_VARIANT_MODELS: Readonly<Record<number, string>> = {
  0: 'city_glass_tower',
  2: 'city_brick_apartment',
  3: 'city_shop',
  4: 'city_skyscraper',
  7: 'city_artdeco',
};

/**
 * Real size of each authored building: how much of its lot it fills (width of the longest side) and its height as a multiple
 * of that width, picked by the note and the lot. Heights keep the proportions of the models, so no tower is a needle and no
 * house is a box; the lot itself follows the urban norm of the template (`URBAN_BLOCK_PITCH`: 28 m lots in New York).
 */
export const AUTHORED_BUILDING_SIZE: Readonly<Record<string, { readonly fill: number; readonly minAspect: number; readonly maxAspect: number }>> = {
  city_brownstone: { fill: 0.8, minAspect: 1.4, maxAspect: 1.8 },
  city_shop: { fill: 0.86, minAspect: 1.2, maxAspect: 1.6 },
  city_brick_apartment: { fill: 0.88, minAspect: 2.6, maxAspect: 3.4 },
  city_hotel: { fill: 0.88, minAspect: 3, maxAspect: 4 },
  city_loft: { fill: 0.9, minAspect: 1.4, maxAspect: 1.9 },
  city_glass_tower: { fill: 0.9, minAspect: 4.5, maxAspect: 6.5 },
  city_skyscraper: { fill: 0.9, minAspect: 5, maxAspect: 7 },
  city_artdeco: { fill: 0.9, minAspect: 5, maxAspect: 7 },
  city_chrysler: { fill: 0.9, minAspect: 4.5, maxAspect: 6.5 },
  city_bank: { fill: 0.9, minAspect: 1.1, maxAspect: 1.4 },
  city_church: { fill: 0.9, minAspect: 1.0, maxAspect: 1.3 },
  city_glass_slab: { fill: 0.92, minAspect: 3.6, maxAspect: 4.6 },
  city_balcony_block: { fill: 0.9, minAspect: 2.8, maxAspect: 3.4 },
  city_tenement: { fill: 0.88, minAspect: 2.3, maxAspect: 2.8 },
  city_stepped_tower: { fill: 0.9, minAspect: 4, maxAspect: 5.2 },
  city_garage: { fill: 0.9, minAspect: 1.6, maxAspect: 2 },
  city_townhouse_row: { fill: 0.92, minAspect: 0.9, maxAspect: 1.2 },
  city_curved_tower: { fill: 0.92, minAspect: 4.2, maxAspect: 6.2 },
  city_round_tower: { fill: 0.9, minAspect: 4.5, maxAspect: 6.5 },
  city_oval_block: { fill: 0.92, minAspect: 1.8, maxAspect: 2.6 },
  city_lit_apartment: { fill: 0.88, minAspect: 2.6, maxAspect: 3.6 },
  city_crown_tower: { fill: 0.88, minAspect: 4.8, maxAspect: 6.8 },
  city_prism_tower: { fill: 0.9, minAspect: 5, maxAspect: 7 },
  // Low and wide: the mall fills its whole block (car park included), the parade of stores a lot.
  city_mall: { fill: 0.96, minAspect: 0.2, maxAspect: 0.24 },
  city_retail_row: { fill: 0.9, minAspect: 0.4, maxAspect: 0.5 },
};

/**
 * Living City at night: a real city of many kinds of buildings, chosen by its zones (`engine/city.ts` `ZONED_CITIES`):
 * modern lit towers downtown (curved and round glass of La Défense, faceted turquoise glass, a floodlit gold crown, a glass
 * slab, a stepped tower, a hotel), stores, banks, a parking garage and shopping centres on the commercial avenues, and
 * brownstones, terraces, tenements and balcony blocks in the residential districts, so no procedural box is drawn and no
 * one model repeats everywhere.
 */
const LIVING_CITY_MODELS: Readonly<Record<number, string>> = {
  0: 'city_curved_tower',
  1: 'city_brownstone',
  2: 'city_lit_apartment',
  3: 'city_shop',
  4: 'city_prism_tower',
  5: 'city_townhouse_row',
  6: 'city_oval_block',
  7: 'city_round_tower',
  8: 'city_crown_tower',
  9: 'city_bank',
  10: 'city_church',
  11: 'city_glass_slab',
  12: 'city_balcony_block',
  13: 'city_tenement',
  14: 'city_stepped_tower',
  15: 'city_garage',
  16: 'city_hotel',
  17: 'city_retail_row',
  18: 'city_mall',
  19: 'city_brick_apartment',
  20: 'city_loft',
};

/** Authored buildings whose facades turn round their axis: their window columns follow the angle (`MW_CURVED`). */
export const CURVED_BUILDING_MODELS: ReadonlySet<string> = new Set(['city_round_tower', 'city_oval_block', 'city_prism_tower', 'city_curved_tower']);

/** Templates whose nine building variants are all authored models: none of the procedural boxes is ever drawn. */
const FULL_BUILDING_MODELS: Readonly<Record<string, Readonly<Record<number, string>>>> = {
  'living-city': LIVING_CITY_MODELS,
  'new-york-skyline': {
    ...BUILDING_VARIANT_MODELS,
    1: 'city_brownstone',
    5: 'city_hotel',
    6: 'city_loft',
    8: 'city_chrysler',
    // Variants 9 and up exist only in cities with an urban norm (`URBAN_VARIANT_TABLE` in `engine/city.ts`).
    9: 'city_bank',
    10: 'city_church',
    11: 'city_glass_slab',
    12: 'city_balcony_block',
    13: 'city_tenement',
    14: 'city_stepped_tower',
    15: 'city_garage',
    16: 'city_townhouse_row',
  },
};

/** The authored building model of each variant index for a template (Living City: 21, by zone; New York Skyline: 17). */
export function buildingModelsOf(templateId: string, planned = false): Readonly<Record<number, string>> {
  return FULL_BUILDING_MODELS[templateId] ?? (planned ? PLAN_BUILDING_MODELS : BUILDING_VARIANT_MODELS);
}

/**
 * A world on a base plan (`generators.plan`): its houses, villas and warehouses are the authored brownstone, townhouse
 * row and loft instead of boxes (the pagoda stays procedural). The same files as New York Skyline, so no new download.
 */
const PLAN_BUILDING_MODELS: Readonly<Record<number, string>> = { ...BUILDING_VARIANT_MODELS, 1: 'city_brownstone', 5: 'city_townhouse_row', 6: 'city_loft' };

/** Fits a building model in the unit box of a building variant: base at y = 0, centred, longest side 1, height 1. */
export function fitBuildingModel(geometry: BufferGeometry): BufferGeometry {
  const g = geometry.clone();
  g.computeBoundingBox();
  const box = g.boundingBox!;
  const side = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  const height = Math.max(1e-6, box.max.y - box.min.y);
  g.translate(-(box.max.x + box.min.x) / 2, -box.min.y, -(box.max.z + box.min.z) / 2);
  g.applyMatrix4(new Matrix4().makeScale(1 / side, 1 / height, 1 / side)); // normals follow through the normal matrix
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

const cache = new Map<string, Promise<BufferGeometry | null>>();
/** Files whose load has finished, so a view that is built again (a colour change) can use them in the same frame. */
const settled = new Map<string, BufferGeometry | null>();

/** The geometry of a file already loaded by `loadModelFile` (`null`: it could not load); `undefined` while it is not known yet. */
export function peekModelFile(file: string): BufferGeometry | null | undefined {
  return settled.get(file);
}

/** The raw merged geometry of a kind's model, loaded once; `null` when there is none or it cannot load. */
export function loadModelGeometry(kind: string, base = '/models'): Promise<BufferGeometry | null> {
  const spec = MODELS[kind];
  if (!spec) return Promise.resolve(null);
  return loadModelFile(spec.file, base);
}

/** The raw merged geometry of a GLB file in `/models`, loaded once; `null` when it cannot load. */
export function loadModelFile(file: string, base = '/models'): Promise<BufferGeometry | null> {
  let promise = cache.get(file);
  if (!promise) {
    promise = loadModelParts(file, base)
      .then((model) => {
        if (!model) return null;
        return mergeGeometries(model.parts.map((p) => p.geometry));
      })
      .catch(() => null)
      .then((geometry) => {
        settled.set(file, geometry);
        return geometry;
      });
    cache.set(file, promise);
  }
  return promise;
}
