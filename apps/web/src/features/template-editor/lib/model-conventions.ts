import type { ModelBlock } from '@/xr/shapes/model-bake';
import { PALETTE_MATERIAL_PREFIX, type ModelParts } from '@/xr/shapes/model-parts';

/**
 * Convention check of an authored or imported model (spec 13, 3.6; `blender-3d-models` skill). Pure: it reads the parsed
 * parts and the model block, and returns what is missing plus the fixes that only change the block. The GLB itself is
 * never rewritten: the world already recentres, rests the base on y = 0 and scales the longest side to the footprint when
 * it draws the model (`fitModel`), so those three are reported as handled, not as problems.
 */

export type ConventionId = 'partNames' | 'materials' | 'origin' | 'forward' | 'size';
export type ConventionLevel = 'ok' | 'info' | 'warn';
/** A change of the model block that fixes the finding (the only data-level fix: the axis the length runs along). */
export type ConventionFix = 'forward';

export interface ConventionFinding {
  readonly id: ConventionId;
  readonly level: ConventionLevel;
  /** Numbers for the message (`{count}`, `{total}`, `{x}`…). */
  readonly values: Readonly<Record<string, number | string>>;
  /** Fixed at run time by `fitModel`: nothing to do. */
  readonly auto: boolean;
  readonly fix: ConventionFix | null;
}

const GENERIC_NAME = /^(mesh|object|node|group|cube|cylinder|sphere|plane|cone|torus|circle|empty|geometry|shape)([._ -]?\d+)?$/i;
const ORIGIN_TOLERANCE = 0.02; // of the longest side
const EXTREME = { min: 0.01, max: 1000 }; // longest side, in model units

interface Box {
  min: [number, number, number];
  max: [number, number, number];
}

function boundsOf(parts: ModelParts): Box | null {
  let box: Box | null = null;
  for (const part of parts.parts) {
    part.geometry.computeBoundingBox();
    const b = part.geometry.boundingBox;
    if (!b || b.isEmpty()) continue;
    box = box
      ? {
          min: [Math.min(box.min[0], b.min.x), Math.min(box.min[1], b.min.y), Math.min(box.min[2], b.min.z)],
          max: [Math.max(box.max[0], b.max.x), Math.max(box.max[1], b.max.y), Math.max(box.max[2], b.max.z)],
        }
      : { min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] };
  }
  return box;
}

export function checkConventions(model: ModelParts, block: Pick<ModelBlock, 'forward'>): ConventionFinding[] {
  const out: ConventionFinding[] = [];
  const total = model.parts.length;

  const generic = model.parts.filter((p) => GENERIC_NAME.test(p.name)).length;
  out.push({ id: 'partNames', level: generic > 0 ? 'warn' : 'ok', values: { count: generic, total }, auto: false, fix: null });

  const plain = model.parts.filter((p) => !p.material.startsWith(PALETTE_MATERIAL_PREFIX)).length;
  out.push({ id: 'materials', level: plain > 0 ? 'info' : 'ok', values: { count: plain, total }, auto: false, fix: null });

  const box = boundsOf(model);
  if (!box) return out;
  const sx = box.max[0] - box.min[0];
  const sy = box.max[1] - box.min[1];
  const sz = box.max[2] - box.min[2];
  const side = Math.max(sx, sz);
  const dx = (box.max[0] + box.min[0]) / 2;
  const dz = (box.max[2] + box.min[2]) / 2;
  const off = side > 0 ? Math.max(Math.abs(dx), Math.abs(dz), Math.abs(box.min[1])) / side : 0;
  out.push({ id: 'origin', level: off > ORIGIN_TOLERANCE ? 'info' : 'ok', values: { offset: Math.round(off * 100) / 100 }, auto: off > ORIGIN_TOLERANCE, fix: null });

  const rounded = (v: number): number => Math.round(v * 100) / 100;
  const lengthOnZ = sz > sx * 1.05 && block.forward === 'x';
  const lengthOnX = sx > sz * 1.05 && block.forward === 'z';
  out.push({
    id: 'forward',
    level: lengthOnZ || lengthOnX ? 'warn' : 'ok',
    values: { x: rounded(sx), z: rounded(sz), axis: block.forward },
    auto: false,
    fix: lengthOnZ || lengthOnX ? 'forward' : null,
  });

  const extreme = side < EXTREME.min || side > EXTREME.max;
  out.push({ id: 'size', level: extreme ? 'warn' : 'ok', values: { side: rounded(side), height: rounded(sy) }, auto: !extreme, fix: null });
  return out;
}

/** The block with the fix applied (the others are handled by the world and change nothing). */
export function applyConventionFix(block: ModelBlock, fix: ConventionFix): ModelBlock {
  if (fix === 'forward') return { ...block, forward: block.forward === 'x' ? 'z' : 'x' };
  return block;
}
