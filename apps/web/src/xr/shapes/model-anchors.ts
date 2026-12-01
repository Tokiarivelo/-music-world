/**
 * Anchors of an authored model (spec 13-authored-models, requirement 5): named points (`anchor:<name>` empties of the
 * GLB) that placement and animation hooks use, for example the tip of a trunk or the door of a house. Pure: model + recipe
 * block in, points out. Part overrides and shape keys do not move an anchor: it marks the file's own point.
 */
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { bakeModel, type ModelBlock } from './model-bake';
import { fitMatrix, type ModelSpec } from './model-catalog';
import type { ModelParts } from './model-parts';

const DEG = Math.PI / 180;

export type Point = readonly [number, number, number];

/** The anchors in the frame `bakeModel` draws (the model's own, with the block's turn): what the object editor shows. */
export function bakedAnchors(model: ModelParts, block: ModelBlock | null | undefined): { name: string; position: Point }[] {
  const turn = block?.rotation;
  let matrix: Matrix4 | null = null;
  if (turn && (turn.x || turn.y || turn.z)) {
    const baked = bakeModel(model, block);
    if (baked) {
      baked.computeBoundingBox();
      const c = baked.boundingBox!.getCenter(new Vector3());
      const q = new Quaternion().setFromEuler(new Euler(turn.x * DEG, turn.y * DEG, turn.z * DEG, 'YXZ'));
      matrix = new Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new Matrix4().makeRotationFromQuaternion(q)).multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z));
      baked.dispose();
    }
  }
  return model.anchors.map((a) => {
    const v = new Vector3(...a.position);
    if (matrix) v.applyMatrix4(matrix);
    return { name: a.name, position: [v.x, v.y, v.z] };
  });
}

/**
 * Where an anchor of a model is in the instance frame (`fitModel`: base at y = 0, centred, longest side 1), or `null`
 * when the model has no such anchor. `footprint` and `nominalHeight` are those given to `fitModel`.
 */
export function anchorOf(
  model: ModelParts,
  block: ModelBlock | null | undefined,
  spec: Pick<ModelSpec, 'forward' | 'flip' | 'scale'>,
  name: string,
  footprint = 1,
  nominalHeight = 1,
): Point | null {
  const baked = bakeModel(model, block);
  const anchor = bakedAnchors(model, block).find((a) => a.name === name);
  if (!baked || !anchor) return null;
  const v = new Vector3(...anchor.position).applyMatrix4(fitMatrix(baked, spec, footprint, nominalHeight));
  baked.dispose();
  return [v.x, v.y, v.z];
}
