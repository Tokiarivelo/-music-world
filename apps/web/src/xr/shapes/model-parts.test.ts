// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BoxGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bakeModel, paletteRoleOf } from './model-bake';
import { anchorOf } from './model-anchors';
import { modelPartsOf, parseModelParts, partsOfScene } from './model-parts';

describe('model parts (13-authored-models 1.3)', () => {
  it('lists one part per mesh with its material, placed in world space', () => {
    const scene = new Group();
    const body = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ name: 'mw:primary', color: 0xff0000 }));
    body.name = 'body';
    const head = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ name: 'skin' }));
    head.name = 'body'; // repeated name
    head.position.set(0, 3, 0);
    scene.add(body, head);
    const parts = partsOfScene(scene);
    expect(parts.map((p) => p.name)).toEqual(['body', 'body_2']);
    expect(parts[0]!.material).toBe('mw:primary');
    expect(parts[1]!.geometry.getAttribute('position').getY(0)).toBeGreaterThan(2);
    expect(parts[0]!.geometry.index).toBeNull();
    expect(parts[0]!.geometry.getAttribute('uv')).toBeUndefined();
  });

  it('names an unnamed mesh part_<n>', () => {
    const scene = new Group();
    scene.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
    expect(partsOfScene(scene)[0]!.name).toBe('part_1');
  });

  it('parses a real GLB of the catalog with at least one part and positions', async () => {
    const file = readFileSync(join(process.cwd(), 'public/models/elephant.glb'));
    const model = await parseModelParts(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
    expect(model).not.toBeNull();
    expect(model!.parts.length).toBeGreaterThan(0);
    for (const p of model!.parts) expect(p.geometry.getAttribute('position').count).toBeGreaterThan(0);
  });

  const load = async (name: string) => {
    const file = readFileSync(join(process.cwd(), `public/models/${name}.glb`));
    return (await parseModelParts(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)))!;
  };

  it('keeps the Blender convention on the elephant: named parts, natural colours, one mergeable layout (1.8)', async () => {
    const model = await load('elephant');
    const names = model.parts.map((p) => p.name);
    for (const name of ['body', 'legs', 'head', 'trunk', 'tail', 'ear_left', 'tusk_right']) expect(names).toContain(name);
    expect(model.parts.every((p) => paletteRoleOf(p.material) === null)).toBe(true);
    expect(mergeGeometries(model.parts.map((p) => p.geometry))).not.toBeNull();
    expect(bakeModel(model, null)!.getAttribute('position').count / 3).toBe(1200);
  });

  it('keeps the Blender convention on the cottage: window glass follows the palette (mw:glow), the rest is unchanged (1.8)', async () => {
    const model = await load('village_cottage');
    const roles = model.parts.map((p) => [p.name, paletteRoleOf(p.material)]).filter(([, r]) => r !== null);
    expect(roles).toEqual([['window_glass', 'glow']]);
    expect(model.parts.map((p) => p.name)).toEqual(expect.arrayContaining(['walls', 'roof', 'chimney', 'door', 'plinth']));
    const merged = mergeGeometries(model.parts.map((p) => p.geometry))!;
    expect(merged.getAttribute('position').count / 3).toBe(3548);
    const baked = bakeModel(model, null, { glow: '#ff00ff' })!;
    expect(baked.getAttribute('position').count / 3).toBe(3548);
  });
});

describe('morphs and anchors (13-authored-models 2.1)', () => {
  function morphScene(relative: boolean) {
    const scene = new Group();
    const geometry = new BoxGeometry(1, 1, 1);
    const pos = geometry.getAttribute('position');
    const up = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      if (!relative) {
        up[i * 3] = pos.getX(i);
        up[i * 3 + 2] = pos.getZ(i);
      }
      up[i * 3 + 1] = (relative ? 0 : pos.getY(i)) + 0.5;
    }
    geometry.morphAttributes.position = [new Float32BufferAttribute(up, 3)];
    geometry.morphTargetsRelative = relative;
    const mesh = new Mesh(geometry, new MeshStandardMaterial());
    mesh.name = 'body';
    mesh.scale.set(2, 2, 2);
    mesh.updateMorphTargets();
    mesh.morphTargetDictionary = { haut: 0 };
    scene.add(mesh);
    const anchor = new Object3D();
    anchor.name = 'anchor:trunk_tip';
    anchor.position.set(1, 2, 3);
    scene.add(anchor);
    return scene;
  }

  for (const relative of [true, false]) {
    it(`lists the shape keys as world-space offsets (${relative ? 'relative' : 'absolute'} targets)`, () => {
      const model = modelPartsOf(morphScene(relative))!;
      expect(model.morphNames).toEqual(['haut']);
      const morph = model.parts[0]!.morphs[0]!;
      expect(morph.name).toBe('haut');
      expect(morph.position.length).toBe(model.parts[0]!.geometry.getAttribute('position').count * 3);
      // 0.5 offset through a scale of 2 is 1 on y, nothing on x and z.
      expect(morph.position[1]).toBeCloseTo(1);
      expect(morph.position[0]).toBeCloseTo(0);
      expect(model.parts[0]!.geometry.morphAttributes.position).toBeUndefined();
    });
  }

  it('lists anchors by name with their world position, and not as parts', () => {
    const model = modelPartsOf(morphScene(true))!;
    expect(model.anchors).toEqual([{ name: 'trunk_tip', position: [1, 2, 3] }]);
    expect(model.parts.map((p) => p.name)).toEqual(['body']);
  });

  it('has no morph and no anchor on a plain model', () => {
    const scene = new Group();
    scene.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
    const model = modelPartsOf(scene)!;
    expect(model.morphNames).toEqual([]);
    expect(model.anchors).toEqual([]);
  });
});

describe('anchorOf (13-authored-models 2.4)', () => {
  const scene = () => {
    const s = new Group();
    const body = new Mesh(new BoxGeometry(4, 2, 2), new MeshStandardMaterial());
    body.name = 'body';
    body.position.set(0, 1, 0);
    const tip = new Object3D();
    tip.name = 'anchor:tip';
    tip.position.set(2, 1, 0);
    s.add(body, tip);
    return modelPartsOf(s)!;
  };
  const block = (rotation = { x: 0, y: 0, z: 0 }) => ({ file: 'x', forward: 'x' as const, flip: false, scale: 1, rotation, tint: null, overrides: {}, morphs: {} });

  it('follows the fit of the model: longest side 1, base on y = 0', () => {
    const p = anchorOf(scene(), block(), { forward: 'x', flip: false, scale: 1 }, 'tip')!;
    expect(p[0]).toBeCloseTo(0.5);
    expect(p[1]).toBeCloseTo(0.25); // half the height of the 2:4 body, same scale on every axis at footprint = nominal height
    expect(p[2]).toBeCloseTo(0);
  });

  it('follows the flip, the block turn and the instance height compensation', () => {
    expect(anchorOf(scene(), block(), { forward: 'x', flip: true, scale: 1 }, 'tip')![0]).toBeCloseTo(-0.5);
    const turned = anchorOf(scene(), block({ x: 0, y: 90, z: 0 }), { forward: 'x', flip: false, scale: 1 }, 'tip')!;
    expect(Math.abs(turned[2])).toBeCloseTo(0.5, 1);
    expect(anchorOf(scene(), block(), { forward: 'x', flip: false, scale: 1 }, 'tip', 1, 0.5)![1]).toBeCloseTo(0.5);
  });

  it('answers null for an unknown anchor', () => {
    expect(anchorOf(scene(), block(), { forward: 'x', flip: false, scale: 1 }, 'door')).toBeNull();
  });
});
