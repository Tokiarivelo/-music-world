/**
 * Bakes an authored model and its recipe edits into one geometry (spec 13-authored-models, requirements 2, 3, 6).
 * Pure: parts + `model` block + palette in, one `BufferGeometry` out (position, normal, and `color` when anything is
 * painted), so a kind keeps one material and one InstancedMesh whatever is edited. The runtime and the object editor
 * both call it. Overrides are data: bounded numbers keyed by part name, never executed.
 */
import { BufferGeometry, Color, Euler, Float32BufferAttribute, Matrix4, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PALETTE_MATERIAL_PREFIX, type ModelParts, type PartMorph } from './model-parts';
import type { ModelSpec } from './model-catalog';
import type { PartPalette } from './node-builder';
import type { ShapeRecipe } from './recipe-builder';

export type ModelBlock = NonNullable<ShapeRecipe['model']>;
export type ModelOverride = ModelBlock['overrides'][string];

const DEG = Math.PI / 180;

/** Colours of the `mw:` roles a palette does not define. */
export const MODEL_ROLE_FALLBACK: Readonly<Record<string, string>> = { glass: '#9fd8ff', glow: '#ffd984' };

/** Palette role of a GLB material name (`mw:primary` → `primary`), or `null` when it is not a palette material. */
export function paletteRoleOf(material: string): string | null {
  return material.startsWith(PALETTE_MATERIAL_PREFIX) ? material.slice(PALETTE_MATERIAL_PREFIX.length) : null;
}

/**
 * The looks of a model recipe that differ by shape keys (spec 13-authored-models 2.6): one block per recipe variant, with the
 * variant's `morphs` laid over the block's own. Empty when no variant has a shape key weight, so a recipe without presets
 * keeps its single draw call. Instance slot `s` wears look `s % length`, each look being one InstancedMesh.
 */
export function morphPresets(block: ModelBlock | null | undefined, variants: readonly { morphs?: Readonly<Record<string, number>> }[] | undefined): ModelBlock[] {
  if (!block || !variants || variants.length < 2 || !variants.some((v) => v.morphs && Object.keys(v.morphs).length > 0)) return [];
  return variants.map((v) => ({ ...block, morphs: { ...block.morphs, ...(v.morphs ?? {}) } }));
}

/** The catalog spec of a kind with the recipe's `model` block laid over it, field by field. */
export function modelSpecOf(base: ModelSpec | undefined, block: ModelBlock | null | undefined): ModelSpec | undefined {
  if (!block) return base;
  return {
    ...base,
    file: block.file,
    forward: block.forward ?? base?.forward ?? 'x',
    flip: block.flip ?? base?.flip,
    scale: (base?.scale ?? 1) * (block.scale ?? 1),
  };
}

function roleColor(role: string, palette?: PartPalette): Color {
  return new Color(palette?.[role] ?? MODEL_ROLE_FALLBACK[role] ?? '#ffffff');
}

function localMatrix(o: ModelOverride, side: number, centre: Vector3): Matrix4 {
  const r = o.rotation;
  const q = new Quaternion().setFromEuler(new Euler((r?.x ?? 0) * DEG, (r?.y ?? 0) * DEG, (r?.z ?? 0) * DEG, 'YXZ'));
  const k = o.scale ?? 1;
  const p = o.position;
  const turn = new Matrix4().compose(new Vector3((p?.x ?? 0) * side, (p?.y ?? 0) * side, (p?.z ?? 0) * side), q, new Vector3(k, k, k));
  // Turn and scale about the part's own centre, then move it.
  return turn.multiply(new Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z)).premultiply(new Matrix4().makeTranslation(centre.x, centre.y, centre.z));
}

/** Weights of the morph targets are bounded like the schema (`ModelBlock.morphs`), whatever a saved recipe says. */
export const MORPH_WEIGHT_MIN = -1;
export const MORPH_WEIGHT_MAX = 2;

/** Adds the weighted shape keys of a part to its positions and normals (in place, on an owned clone). */
function applyMorphs(g: BufferGeometry, morphs: readonly PartMorph[], weights: Readonly<Record<string, number>>): void {
  const position = g.getAttribute('position');
  const normal = g.getAttribute('normal');
  let moved = false;
  for (const m of morphs) {
    const raw = weights[m.name];
    if (!raw || !Number.isFinite(raw) || m.position.length !== position.count * 3) continue;
    const w = Math.min(MORPH_WEIGHT_MAX, Math.max(MORPH_WEIGHT_MIN, raw));
    for (let i = 0; i < m.position.length; i += 1) (position.array as Float32Array)[i]! += m.position[i]! * w;
    if (normal && m.normal && m.normal.length === m.position.length) {
      for (let i = 0; i < m.normal.length; i += 1) (normal.array as Float32Array)[i]! += m.normal[i]! * w;
    }
    moved = true;
  }
  if (!moved) return;
  position.needsUpdate = true;
  if (normal) {
    const n = normal.array as Float32Array;
    for (let i = 0; i < n.length; i += 3) {
      const len = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) || 1;
      n[i] = n[i]! / len;
      n[i + 1] = n[i + 1]! / len;
      n[i + 2] = n[i + 2]! / len;
    }
    normal.needsUpdate = true;
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

function isIdentity(o: ModelOverride): boolean {
  const p = o.position;
  const r = o.rotation;
  return !(p?.x || p?.y || p?.z || r?.x || r?.y || r?.z) && (o.scale ?? 1) === 1;
}

/** Longest side of the unedited model's bounding box: the unit of the position overrides. */
export function modelSide(parts: ModelParts): number {
  const all = mergeGeometries(parts.parts.map((p) => p.geometry));
  if (!all) return 1;
  all.computeBoundingBox();
  const size = all.boundingBox!.getSize(new Vector3());
  all.dispose();
  return Math.max(size.x, size.y, size.z) || 1;
}

export interface BakedPart {
  readonly name: string;
  readonly geometry: BufferGeometry;
}

/**
 * The visible parts with their overrides, colours and the tint applied, one geometry each (in the model's own frame,
 * before `fitModel`). The object editor draws these one by one to pick them; `bakeModel` merges them.
 * `side` for the position overrides is the longest side of the unedited model's bounding box, so a position of 1 moves a
 * part by the model's own length.
 */
export function bakeParts(parts: ModelParts, block: ModelBlock | null | undefined, palette?: PartPalette): BakedPart[] {
  const overrides = block?.overrides ?? {};
  const tint = block?.tint ? new Color(block.tint) : null;
  const side = Object.keys(overrides).length > 0 ? modelSide(parts) : 1;
  const painted = tint !== null || parts.parts.some((p) => p.geometry.hasAttribute('color') || paletteRoleOf(p.material) !== null) ||
    Object.values(overrides).some((o) => o.color || o.colorRole);
  const morphWeights = block?.morphs && Object.keys(block.morphs).length > 0 ? block.morphs : null;
  const baked: BakedPart[] = [];
  for (const part of parts.parts) {
    const o = overrides[part.name];
    if (o?.hidden) continue;
    const g = part.geometry.clone();
    if (morphWeights && part.morphs.length > 0) applyMorphs(g, part.morphs, morphWeights);
    if (o && !isIdentity(o)) {
      g.computeBoundingBox();
      g.applyMatrix4(localMatrix(o, side, g.boundingBox!.getCenter(new Vector3())));
    }
    if (painted) {
      const count = g.getAttribute('position').count;
      const role = paletteRoleOf(part.material);
      const flat = o?.color ? new Color(o.color) : o?.colorRole ? roleColor(o.colorRole, palette) : null;
      const base = flat ?? (role ? roleColor(role, palette) : part.baseColor && !g.hasAttribute('color') ? part.baseColor : new Color(1, 1, 1));
      const own = g.getAttribute('color');
      const out = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        // A flat override replaces the baked colour; a palette material or a plain material multiplies it.
        const k = own && !flat ? [own.getX(i), own.getY(i), own.getZ(i)] : [1, 1, 1];
        out[i * 3] = base.r * k[0]! * (tint?.r ?? 1);
        out[i * 3 + 1] = base.g * k[1]! * (tint?.g ?? 1);
        out[i * 3 + 2] = base.b * k[2]! * (tint?.b ?? 1);
      }
      g.setAttribute('color', new Float32BufferAttribute(out, 3));
    }
    baked.push({ name: part.name, geometry: g });
  }
  return baked;
}

/** One merged geometry in the model's own frame (before `fitModel`), or `null` when no part is visible. */
export function bakeModel(parts: ModelParts, block: ModelBlock | null | undefined, palette?: PartPalette): BufferGeometry | null {
  const turn = block?.rotation;
  const modelTurn = turn && (turn.x || turn.y || turn.z);
  const pieces = bakeParts(parts, block, palette).map((p) => p.geometry);
  if (pieces.length === 0) return null;
  const merged = mergeGeometries(pieces);
  for (const g of pieces) g.dispose();
  if (merged && modelTurn) {
    merged.computeBoundingBox();
    const c = merged.boundingBox!.getCenter(new Vector3());
    const q = new Quaternion().setFromEuler(new Euler(turn!.x * DEG, turn!.y * DEG, turn!.z * DEG, 'YXZ'));
    merged.applyMatrix4(new Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new Matrix4().makeRotationFromQuaternion(q)).multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z)));
  }
  return merged;
}
