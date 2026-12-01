import { BUILDING_VARIANTS, CABIN_RECIPE, SIGNAL_POLE_RECIPE, SITE_CRANE_RECIPE, SITE_SCAFFOLD_RECIPE, TRAIN_RECIPE, buildingRecipeName, buildingVariantOfRecipe, isCityKind, templateHasCity } from '@/engine/city';
import { templateIsCity } from '@/engine/town';
import { roleOf, worldPlanKind, type ObjectRole } from '@/engine/world-plan';
import { hasModel } from '@/xr/shapes/model-catalog';
import { kindRecipeName, KIND_RECIPE_PREFIX } from '@/xr/shapes/builtin-shapes';
import type { Template } from '@/templates/generated';
import { BUILTIN_KINDS } from '../consts/template-editor.consts';
import { editabilityOf, type EditState } from './editability';

/** Pure inventory of the objects a template uses (spec 12, task 2.1). No React, no I/O. */

type Kind = Template['mappings'][number]['spawn'];

export interface ObjectUsage {
  /** Mapping rules that spawn this kind from notes. */
  readonly mappings: number;
  /** Objects of this kind that stand from the first frame (sum of the scenery counts). */
  readonly scenery: number;
  /** Zones that confine this kind. */
  readonly zones: number;
}

export type ObjectOrigin = 'recipe' | 'builtin';

export interface InventoryObject {
  readonly kind: Kind;
  /** Display name: the recipe name, or the builtin kind. */
  readonly name: string;
  readonly role: ObjectRole;
  readonly origin: ObjectOrigin;
  /** Index in `template.recipes` when the object is an editable recipe. */
  readonly recipeIndex: number | null;
  /** The city places it as a building, garden or monument (not by notes alone). */
  readonly cityKind: 'building' | 'garden' | 'monument' | 'roadside' | null;
  /** An authored 3D model replaces the procedural shape at runtime. */
  readonly authored: boolean;
  /** GLB the recipe of this object shows (`model.file`: a `/models` name, or `a_<hex>` for an imported one), if any. */
  readonly modelFile: string | null;
  /** How the object can be edited (spec 13, 5.2): as parts, through parameters, as a model, or not yet. */
  readonly editState: EditState;
  readonly usage: ObjectUsage;
  /** A recipe `kind_<kind>` stands in for this builtin kind in the world: its edits are what the world draws. */
  readonly customised: boolean;
  /** The engine object this recipe replaces (`building_<variant>`, `site_scaffold`, `site_crane`, `signal_pole`), if any. */
  readonly replaces: EngineObjectId | null;
}

const NO_USAGE: ObjectUsage = { mappings: 0, scenery: 0, zones: 0 };

function recipeNameOf(kind: Kind): string | null {
  return kind.startsWith('recipe:') ? kind.slice('recipe:'.length) : null;
}

/** Every object of the template with its usage, in a stable order: recipes first, then builtins, by name. */
export function templateObjects(template: Template): InventoryObject[] {
  const usage = new Map<Kind, ObjectUsage>();
  const bump = (kind: Kind, change: Partial<Record<keyof ObjectUsage, number>>): void => {
    const u = usage.get(kind) ?? NO_USAGE;
    usage.set(kind, {
      mappings: u.mappings + (change.mappings ?? 0),
      scenery: u.scenery + (change.scenery ?? 0),
      zones: u.zones + (change.zones ?? 0),
    });
  };
  for (const m of template.mappings ?? []) bump(m.spawn, { mappings: 1 });
  for (const s of template.scenery ?? []) bump(s.kind, { scenery: s.count });
  for (const z of template.zones ?? []) bump(z.kind, { zones: 1 });
  const recipes = template.recipes ?? [];
  /** Builtin kind a `kind_<kind>` recipe stands in for: it is shown on that kind, not as an object of its own. */
  const builtinOf = (recipeName: string): Kind | null => {
    const k = recipeName.startsWith(KIND_RECIPE_PREFIX) ? recipeName.slice(KIND_RECIPE_PREFIX.length) : '';
    return k !== 'building' && (BUILTIN_KINDS as readonly string[]).includes(k) ? (k as Kind) : null;
  };
  recipes.forEach((r) => {
    const own = builtinOf(r.name);
    if (own) {
      if (!usage.has(own)) usage.set(own, NO_USAGE); // a customised kind is in the inventory even when no rule uses it
      if (!usage.has(`recipe:${r.name}` as Kind)) return;
    }
    const kind = `recipe:${r.name}` as Kind;
    if (!usage.has(kind)) usage.set(kind, NO_USAGE); // a recipe nobody uses is still in the inventory
  });
  const objects = [...usage.entries()].map(([kind, u]): InventoryObject => {
    const name = recipeNameOf(kind);
    const standIn = name === null && kind !== 'building' ? recipes.findIndex((r) => r.name === kindRecipeName(kind)) : -1;
    const recipeIndex = name === null ? (standIn >= 0 ? standIn : null) : recipes.findIndex((r) => r.name === name);
    return {
      kind,
      name: name ?? kind,
      role: roleOf(kind),
      origin: recipeIndex !== null && recipeIndex >= 0 ? 'recipe' : 'builtin',
      recipeIndex: recipeIndex !== null && recipeIndex >= 0 ? recipeIndex : null,
      cityKind: isCityKind(kind),
      authored: hasModel(kind) && standIn < 0, // an edited builtin is no longer drawn from its authored model
      modelFile: recipeIndex !== null && recipeIndex >= 0 ? (recipes[recipeIndex]?.model?.file ?? null) : null,
      customised: standIn >= 0,
      editState: recipeIndex !== null && recipeIndex >= 0 ? 'parts' : (editabilityOf(kind)?.state ?? 'not-yet'),
      usage: u,
      replaces: name === null ? null : engineIdOfRecipe(name),
    };
  });
  return objects.sort((a, b) => Number(b.origin === 'recipe') - Number(a.origin === 'recipe') || a.name.localeCompare(b.name));
}

export function totalUses(object: InventoryObject): number {
  return object.usage.mappings + object.usage.scenery + object.usage.zones;
}

/** Something the world adds to the template at run time: shown in the inventory, not edited as a recipe. */
const REEF_THEMES = ['keep', 'village', 'forest', 'crystal', 'kelp', 'coral', 'sand', 'wreck'] as const;
export type EngineObjectId =
  | `building.${(typeof BUILDING_VARIANTS)[number]}`
  | 'scaffold' | 'crane' | 'train' | 'cabin' | 'streets' | 'lakes' | 'bridges' | 'signals'
  | `patch.${(typeof REEF_THEMES)[number]}`;

export interface EngineObject {
  /** Stable id, also the i18n key suffix (`inventory.engine.item.<id>`). */
  readonly id: EngineObjectId;
  readonly group: 'city' | 'reef';
  /** Index into `buildingVariantGeometries()` for a building; `'scaffold'`, `'crane'`, `'pole'` for the other shapes; none otherwise. */
  readonly shape: number | 'scaffold' | 'crane' | 'pole' | 'train' | 'cabin' | null;
  /** Name of the recipe that replaces it in this template's city, when it can be edited as a recipe. */
  readonly recipe: string | null;
  /** Where its look comes from when it is not a shape (the template setting to change), as an i18n key suffix. */
  readonly control: 'terrain' | 'layout' | null;
}

/** Engine object id of a recipe that replaces one, or `null`. */
export function engineIdOfRecipe(name: string): EngineObjectId | null {
  const variant = buildingVariantOfRecipe(name);
  if (variant) return `building.${variant}`;
  if (name === SITE_SCAFFOLD_RECIPE) return 'scaffold';
  if (name === SITE_CRANE_RECIPE) return 'crane';
  if (name === SIGNAL_POLE_RECIPE) return 'signals';
  if (name === TRAIN_RECIPE) return 'train';
  if (name === CABIN_RECIPE) return 'cabin';
  return null;
}

/**
 * What the engine builds around the objects of the template: the nine building variants, the streets, lakes, bridges,
 * traffic signals and construction sites of a city; the patches (themes) of a reef or a realm.
 */
export function engineObjects(template: Template): EngineObject[] {
  if (templateHasCity(template)) {
    return [
      ...BUILDING_VARIANTS.map((v, i): EngineObject => ({ id: `building.${v}`, group: 'city', shape: i, recipe: buildingRecipeName(v), control: null })),
      { id: 'scaffold', group: 'city', shape: 'scaffold', recipe: SITE_SCAFFOLD_RECIPE, control: null },
      { id: 'crane', group: 'city', shape: 'crane', recipe: SITE_CRANE_RECIPE, control: null },
      { id: 'signals', group: 'city', shape: 'pole', recipe: SIGNAL_POLE_RECIPE, control: null },
      ...(templateIsCity(template) ? [{ id: 'train', group: 'city', shape: 'train', recipe: TRAIN_RECIPE, control: null } as EngineObject] : []),
      { id: 'cabin', group: 'city', shape: 'cabin', recipe: CABIN_RECIPE, control: null },
      { id: 'streets', group: 'city', shape: null, recipe: null, control: 'terrain' },
      { id: 'lakes', group: 'city', shape: null, recipe: null, control: 'terrain' },
      { id: 'bridges', group: 'city', shape: null, recipe: null, control: 'terrain' },
    ];
  }
  const plan = worldPlanKind(template);
  if (plan === 'reef' || plan === 'realm') return REEF_THEMES.map((theme): EngineObject => ({ id: `patch.${theme}`, group: 'reef', shape: null, recipe: null, control: 'layout' }));
  return [];
}
