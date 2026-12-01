// @vitest-environment node
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { bakeModel, modelSpecOf, paletteRoleOf, type ModelBlock } from './model-bake';
import { parseModelParts, partsOfScene } from './model-parts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function parts(...defs: [string, string, number][]) {
  const scene = new Group();
  for (const [name, material, x] of defs) {
    const m = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ name: material, color: 0x336699 }));
    m.name = name;
    m.position.x = x;
    scene.add(m);
  }
  return { parts: partsOfScene(scene) };
}
const block = (over: Partial<ModelBlock> = {}): ModelBlock => ({ file: 'x', forward: 'x', flip: false, scale: 1, rotation: { x: 0, y: 0, z: 0 }, tint: null, overrides: {}, ...over });

describe('bakeModel (13-authored-models 1.4)', () => {
  const model = parts(['body', 'mw:primary', 0], ['tail', 'skin', 3]);

  it('matches the merged geometry of the parts when nothing is edited and nothing is painted', () => {
    const plain = parts(['a', 'skin', 0], ['b', 'skin', 3]);
    const baked = bakeModel(plain, null)!;
    const merged = mergeGeometries(plain.parts.map((p) => p.geometry))!;
    expect(Array.from(baked.getAttribute('position').array)).toEqual(Array.from(merged.getAttribute('position').array));
    expect(baked.hasAttribute('color')).toBe(false);
  });

  it('hides a part', () => {
    const all = bakeModel(model, block())!.getAttribute('position').count;
    const less = bakeModel(model, block({ overrides: { tail: { hidden: true } as never } }))!.getAttribute('position').count;
    expect(less).toBe(all / 2);
    expect(bakeModel(model, block({ overrides: { body: { hidden: true } as never, tail: { hidden: true } as never } }))).toBeNull();
  });

  it('moves a part by a share of the model length and scales it about its own centre', () => {
    const base = bakeModel(model, block())!;
    const moved = bakeModel(model, block({ overrides: { tail: { position: { x: 1, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 } as never } }))!;
    base.computeBoundingBox();
    moved.computeBoundingBox();
    expect(moved.boundingBox!.max.x - base.boundingBox!.max.x).toBeCloseTo(4, 5); // model length is 4 (x from -0.5 to 3.5)
    const big = bakeModel(model, block({ overrides: { tail: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 2 } as never } }))!;
    big.computeBoundingBox();
    expect(big.boundingBox!.max.x).toBeCloseTo(4, 5); // 3 + 0.5 -> 3 + 1 about the centre 3
    expect(big.boundingBox!.min.x).toBeCloseTo(-0.5, 5);
  });

  it('resolves mw: materials from the palette, and keeps other materials their own colour', () => {
    const g = bakeModel(model, block(), { primary: '#ff0000' })!;
    const c = g.getAttribute('color');
    expect(c.getX(0)).toBeCloseTo(1, 5);
    expect(c.getY(0)).toBeCloseTo(0, 5);
    const tail = 36; // box = 36 non-indexed vertices
    expect(c.getZ(tail)).toBeGreaterThan(c.getX(tail)); // 0x336699 is bluer than red
    expect(paletteRoleOf('mw:accent')).toBe('accent');
    expect(paletteRoleOf('skin')).toBeNull();
  });

  it('overrides colour by role or hex, hex winning, and tints everything', () => {
    const role = bakeModel(model, block({ overrides: { tail: { colorRole: 'accent' } as never } }), { accent: '#00ff00' })!.getAttribute('color');
    expect(role.getY(36)).toBeCloseTo(1, 5);
    const hex = bakeModel(model, block({ overrides: { tail: { colorRole: 'accent', color: '#0000ff' } as never } }), { accent: '#00ff00' })!.getAttribute('color');
    expect(hex.getZ(36)).toBeCloseTo(1, 5);
    expect(hex.getY(36)).toBeCloseTo(0, 5);
    const tinted = bakeModel(model, block({ tint: '#808080' }), { primary: '#ffffff' })!.getAttribute('color');
    expect(tinted.getX(0)).toBeLessThan(0.5);
  });

  it('merges the catalog spec and the recipe block field by field', () => {
    expect(modelSpecOf({ file: 'elephant', forward: 'z', scale: 2 }, block({ file: 'elephant', forward: 'x', scale: 1.5 }))).toMatchObject({ forward: 'x', scale: 3 });
    expect(modelSpecOf({ file: 'a', forward: 'x' }, null)).toEqual({ file: 'a', forward: 'x' });
  });

  it('keeps a catalog model within its triangle count whatever is edited: one geometry, never more triangles', async () => {
    const file = readFileSync(join(process.cwd(), 'public/models/elephant.glb'));
    const loaded = (await parseModelParts(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)))!;
    const plain = bakeModel(loaded, null)!;
    const name = loaded.parts[0]!.name;
    const edited = bakeModel(loaded, block({ tint: '#ffffff', overrides: { [name]: { scale: 2, position: { x: 0, y: 0.1, z: 0 }, rotation: { x: 10, y: 0, z: 0 }, colorRole: 'accent' } as never } }), { accent: '#ff00ff' })!;
    const triangles = (g: typeof plain) => g.getAttribute('position').count / 3;
    expect(triangles(edited)).toBe(triangles(plain));
    expect(triangles(plain)).toBeLessThanOrEqual(5000);
    expect(edited.index).toBeNull();
  });
});
