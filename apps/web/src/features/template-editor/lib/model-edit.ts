import { Euler, Quaternion } from 'three';
import { MODELS } from '@/xr/shapes/model-catalog';
import type { ModelBlock, ModelOverride } from '@/xr/shapes/model-bake';
import type { Template } from '@/templates/generated';
import type { Recipe } from './object-history';

/**
 * Pure edits of an authored model's `model` block (spec 13-authored-models, phase 1). Overrides are data keyed by the
 * name of a GLB mesh; an override equal to the default is dropped, so an untouched model stays `overrides: {}`.
 */

export const MAX_OVERRIDES = 32;
const DEG = Math.PI / 180;
const ZERO = { x: 0, y: 0, z: 0 } as const;

export const DEFAULT_OVERRIDE: ModelOverride = { hidden: false, position: ZERO, rotation: ZERO, scale: 1, colorRole: null, color: null } as unknown as ModelOverride;

const round = (v: number, n = 1000): number => Math.round(v * n) / n;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The model block a recipe edits: its own, or (for a recipe with no parts of its own) the one of the catalog kind. */
export function modelBlockOf(recipe: Recipe | null, kind: string): ModelBlock | null {
  if (!recipe) return null;
  if (recipe.model) return recipe.model;
  const spec = MODELS[kind];
  if (!spec || (recipe.nodes?.length ?? 0) > 0) return null;
  return { file: spec.file, forward: spec.forward, flip: spec.flip ?? false, scale: 1, rotation: { ...ZERO }, tint: null, overrides: {}, morphs: {} };
}

function isDefault(o: ModelOverride): boolean {
  return !o.hidden && !o.color && !o.colorRole && (o.scale ?? 1) === 1 &&
    !(o.position?.x || o.position?.y || o.position?.z) && !(o.rotation?.x || o.rotation?.y || o.rotation?.z);
}

/** The override of a part (the default one when it has none). */
export function overrideOf(block: ModelBlock, part: string): ModelOverride {
  return block.overrides[part] ?? DEFAULT_OVERRIDE;
}

/** The block with `patch` laid over a part's override. A default override is removed; more than 32 are refused (same block). */
export function patchOverride(block: ModelBlock, part: string, patch: Partial<ModelOverride>): ModelBlock {
  const next = { ...overrideOf(block, part), ...patch } as ModelOverride;
  const overrides = { ...block.overrides };
  if (isDefault(next)) delete overrides[part];
  else if (part in overrides || Object.keys(overrides).length < MAX_OVERRIDES) overrides[part] = next;
  else return block;
  return { ...block, overrides };
}

/** The same patch on several parts. */
export function patchOverrides(block: ModelBlock, parts: readonly string[], patch: Partial<ModelOverride>): ModelBlock {
  return parts.reduce((b, part) => patchOverride(b, part, patch), block);
}

/** Back to the file as authored: no override on these parts (all of them when `parts` is omitted). */
export function resetOverrides(block: ModelBlock, parts?: readonly string[]): ModelBlock {
  if (!parts) return { ...block, overrides: {} };
  const overrides = { ...block.overrides };
  for (const p of parts) delete overrides[p];
  return { ...block, overrides };
}

export interface GizmoDelta {
  readonly mode: 'translate' | 'rotate' | 'scale';
  /** Move in the model's own units. */
  readonly translation: readonly [number, number, number];
  /** Turn in the model's frame, as a quaternion x, y, z, w. */
  readonly quaternion: readonly [number, number, number, number];
  /** Scale factor of the gizmo (per axis); a part scales uniformly by the mean. */
  readonly scale: readonly [number, number, number];
}

/** An override moved, turned or scaled by one gizmo drag. `side` is the unit of position overrides (see `modelSide`). */
export function applyDelta(o: ModelOverride, delta: GizmoDelta, side: number): ModelOverride {
  if (delta.mode === 'translate') {
    const p = o.position ?? ZERO;
    return {
      ...o,
      position: { x: clamp(round(p.x + delta.translation[0] / side), -2, 2), y: clamp(round(p.y + delta.translation[1] / side), -2, 2), z: clamp(round(p.z + delta.translation[2] / side), -2, 2) },
    };
  }
  if (delta.mode === 'rotate') {
    const r = o.rotation ?? ZERO;
    const now = new Quaternion().setFromEuler(new Euler(r.x * DEG, r.y * DEG, r.z * DEG, 'YXZ'));
    const turned = new Quaternion(...delta.quaternion).multiply(now);
    const e = new Euler().setFromQuaternion(turned, 'YXZ');
    return { ...o, rotation: { x: clamp(round(e.x / DEG, 10), -180, 180), y: clamp(round(e.y / DEG, 10), -180, 180), z: clamp(round(e.z / DEG, 10), -180, 180) } };
  }
  const k = (delta.scale[0] + delta.scale[1] + delta.scale[2]) / 3;
  return { ...o, scale: clamp(round((o.scale ?? 1) * k), 0.1, 4) };
}

/** A gizmo drag on several parts: the same delta on each. */
export function applyDeltaTo(block: ModelBlock, parts: readonly string[], delta: GizmoDelta, side: number): ModelBlock {
  return parts.reduce((b, part) => patchOverride(b, part, applyDelta(overrideOf(b, part), delta, side)), block);
}

/** The recipe with its model block replaced (a recipe cannot go back to no block through this). */
export function withModel(recipe: Recipe, block: ModelBlock): Recipe {
  return { ...recipe, model: block };
}

/** Applies a change of the `model` block to recipe `index` of the template. */
export function updateModel(template: Template, index: number, block: ModelBlock): Template {
  const recipe = template.recipes[index];
  if (!recipe) return template;
  return { ...template, recipes: template.recipes.map((r, i) => (i === index ? withModel(r, block) : r)) };
}

export const MAX_MORPHS = 8;
export const MORPH_MIN = -1;
export const MORPH_MAX = 2;

/** The model as a whole (scale, turn, tint). Defaults are stored as the defaults, so an untouched model stays untouched. */
export function patchModelSettings(block: ModelBlock, patch: Partial<Pick<ModelBlock, 'scale' | 'rotation' | 'tint'>>): ModelBlock {
  const next = { ...block, ...patch };
  if (patch.scale !== undefined) next.scale = clamp(round(patch.scale), 0.1, 4);
  return next;
}

/** One shape key weight. 0 removes the entry; a ninth shape key is refused (same block). */
export function setMorph(block: ModelBlock, name: string, weight: number): ModelBlock {
  const morphs = { ...(block.morphs ?? {}) };
  const w = Number.isFinite(weight) ? clamp(round(weight, 100), MORPH_MIN, MORPH_MAX) : 0;
  if (w === 0) delete morphs[name];
  else if (name in morphs || Object.keys(morphs).length < MAX_MORPHS) morphs[name] = w;
  else return block;
  return { ...block, morphs };
}

/** Back to the file as authored for the whole model: scale, turn, tint and shape keys (part overrides stay). */
export function resetModelSettings(block: ModelBlock): ModelBlock {
  return { ...block, scale: 1, rotation: { ...ZERO }, tint: null, morphs: {} };
}
