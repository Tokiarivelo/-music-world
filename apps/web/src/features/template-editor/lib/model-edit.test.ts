import { describe, expect, it } from 'vitest';
import type { ModelBlock } from '@/xr/shapes/model-bake';
import { applyDelta, applyDeltaTo, MAX_OVERRIDES, modelBlockOf, overrideOf, patchOverride, resetOverrides } from './model-edit';
import type { Recipe } from './object-history';

const block = (): ModelBlock => ({ file: 'elephant', forward: 'x', flip: false, scale: 1, rotation: { x: 0, y: 0, z: 0 }, tint: null, overrides: {}, morphs: {} });
const IDENTITY = [0, 0, 0, 1] as const;

describe('model edits (13-authored-models 1.6)', () => {
  it('hides a part and drops the override again when it returns to the default', () => {
    const hidden = patchOverride(block(), 'trunk', { hidden: true });
    expect(overrideOf(hidden, 'trunk').hidden).toBe(true);
    const back = patchOverride(hidden, 'trunk', { hidden: false });
    expect(back.overrides).toEqual({});
  });

  it('never grows past the override limit, but still edits an existing one', () => {
    let b = block();
    for (let i = 0; i < MAX_OVERRIDES + 3; i += 1) b = patchOverride(b, `p${i}`, { hidden: true });
    expect(Object.keys(b.overrides)).toHaveLength(MAX_OVERRIDES);
    expect(patchOverride(b, 'p0', { colorRole: 'accent' }).overrides.p0!.colorRole).toBe('accent');
  });

  it('turns a gizmo drag into position (in model units), rotation and scale', () => {
    const o = overrideOf(block(), 'x');
    expect(applyDelta(o, { mode: 'translate', translation: [0.5, 0, -1], quaternion: IDENTITY, scale: [1, 1, 1] }, 2).position).toEqual({ x: 0.25, y: 0, z: -0.5 });
    const q = Math.sin(Math.PI / 4); // 90 degrees about y
    const turned = applyDelta(o, { mode: 'rotate', translation: [0, 0, 0], quaternion: [0, q, 0, q], scale: [1, 1, 1] }, 1);
    expect(turned.rotation!.y).toBeCloseTo(90, 0);
    expect(applyDelta({ ...o, scale: 2 }, { mode: 'scale', translation: [0, 0, 0], quaternion: IDENTITY, scale: [1.5, 1.5, 1.5] }, 1).scale).toBe(3);
    expect(applyDelta({ ...o, scale: 3 }, { mode: 'scale', translation: [0, 0, 0], quaternion: IDENTITY, scale: [9, 9, 9] }, 1).scale).toBe(4); // bounded
  });

  it('applies one drag to several parts and resets them', () => {
    const delta = { mode: 'translate' as const, translation: [1, 0, 0] as const, quaternion: IDENTITY, scale: [1, 1, 1] as const };
    const moved = applyDeltaTo(block(), ['a', 'b'], delta, 1);
    expect(Object.keys(moved.overrides)).toEqual(['a', 'b']);
    expect(Object.keys(resetOverrides(moved, ['a']).overrides)).toEqual(['b']);
    expect(resetOverrides(moved).overrides).toEqual({});
  });

  it('opens a catalog model through a recipe with no parts, but not a recipe that has parts of its own', () => {
    const empty = { name: 'elephant', nodes: [], parts: [], variants: [], model: null } as unknown as Recipe;
    expect(modelBlockOf(empty, 'recipe:elephant')?.file).toBe('elephant');
    expect(modelBlockOf(empty, 'recipe:house')).toBeNull();
    expect(modelBlockOf({ ...empty, nodes: [{ id: 'a' }] } as unknown as Recipe, 'recipe:elephant')).toBeNull();
    expect(modelBlockOf({ ...empty, model: block() }, 'recipe:nothing')?.file).toBe('elephant');
  });
});
