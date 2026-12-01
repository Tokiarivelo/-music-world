// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { parseModelParts, partsOfScene } from './model-parts';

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
});
