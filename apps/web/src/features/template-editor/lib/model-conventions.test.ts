import { BoxGeometry, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import type { ModelBlock } from '@/xr/shapes/model-bake';
import type { ModelParts } from '@/xr/shapes/model-parts';
import { applyConventionFix, checkConventions } from './model-conventions';

const BLOCK = { file: 'x', forward: 'x', flip: false, scale: 1, rotation: { x: 0, y: 0, z: 0 }, tint: null, overrides: {}, morphs: {} } as ModelBlock;

function part(name: string, material: string, w: number, h: number, d: number, at: [number, number, number] = [0, h / 2, 0]) {
  const geometry: BufferGeometry = new BoxGeometry(w, h, d).translate(...at);
  return { name, geometry, material, baseColor: null, morphs: [] };
}
const model = (...parts: ReturnType<typeof part>[]): ModelParts => ({ parts, anchors: [], morphNames: [] });
const find = (m: ModelParts, b = BLOCK) => Object.fromEntries(checkConventions(m, b).map((f) => [f.id, f]));

describe('model conventions (13-authored-models 3.6)', () => {
  it('passes a named, palette-coloured model whose base rests on the origin', () => {
    const f = find(model(part('body', 'mw:primary', 2, 1, 1), part('roof', 'mw:accent', 1, 0.2, 1, [0, 1.1, 0])));
    expect(Object.values(f).map((x) => x.level)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
  });

  it('flags generic names and plain materials with counts', () => {
    const f = find(model(part('Cube.001', '', 1, 1, 1), part('Mesh_3', 'wood', 1, 1, 1), part('door', 'mw:accent', 1, 1, 1)));
    expect(f.partNames).toMatchObject({ level: 'warn', values: { count: 2, total: 3 } });
    expect(f.materials).toMatchObject({ level: 'info', values: { count: 2, total: 3 } });
  });

  it('reports an off-centre origin as fixed by the world, not as a problem to fix by hand', () => {
    const f = find(model(part('body', 'mw:primary', 2, 1, 1, [5, 3, 0])));
    expect(f.origin).toMatchObject({ level: 'info', auto: true, fix: null });
    expect(f.size!.auto).toBe(true);
  });

  it('offers to turn the length axis when the model is longer on z than its forward axis says', () => {
    const m = model(part('body', 'mw:primary', 1, 1, 3));
    const f = find(m);
    expect(f.forward).toMatchObject({ level: 'warn', fix: 'forward' });
    const fixed = applyConventionFix(BLOCK, 'forward');
    expect(fixed.forward).toBe('z');
    expect(find(m, fixed).forward!.level).toBe('ok');
  });

  it('warns about an extreme size and survives an empty model', () => {
    expect(find(model(part('body', 'mw:primary', 5000, 1, 1))).size!.level).toBe('warn');
    expect(checkConventions(model(), BLOCK).map((f) => f.id)).toEqual(['partNames', 'materials']);
  });
});
