// @vitest-environment node
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { BoxGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { fitBuildingModel, fitModel, hasModel, MODELS, MODEL_VARIANTS, variantOf } from './model-catalog';

const MODELS_DIR = join(process.cwd(), 'public/models');

describe('model catalog (I21)', () => {
  it('every catalogued kind has its GLB file, and the licence file lists it', () => {
    const licence = existsSync(join(MODELS_DIR, 'LICENSE.md'));
    expect(licence).toBe(true);
    for (const [kind, spec] of Object.entries(MODELS)) {
      expect(existsSync(join(MODELS_DIR, `${spec.file}.glb`)), kind).toBe(true);
      expect(hasModel(kind)).toBe(true);
    }
  });

  it('keeps the whole catalog small (about 10 MB, 3 MB of them tree species, with the fences, the zoo and the city buildings, far under the 40 MB budget)', () => {
    const bytes = readdirSync(MODELS_DIR)
      .filter((f) => f.endsWith('.glb'))
      .reduce((n, f) => n + statSync(join(MODELS_DIR, f)).size, 0);
    expect(bytes).toBeLessThan(12_800_000); // raised knowingly: the four real cars (`build_cars.py`, about 400 KB each since the shape pass), the metro, cable and tour interiors (R7) and the ride roadster (310 KB)
  });

  it('fits a model on the plate: base at 0, centred, length along +x, proportions kept', () => {
    // 2 long (z), 1 wide (x), 0.5 high: a car-like box standing below the origin
    const raw = new BoxGeometry(1, 0.5, 2).translate(3, -4, 5);
    const g = fitModel(raw, { forward: 'z' }, 0.3, 0.16);
    const box = g.boundingBox!;
    expect(box.min.y).toBeCloseTo(0, 6);
    expect((box.max.x + box.min.x) / 2).toBeCloseTo(0, 6);
    expect((box.max.z + box.min.z) / 2).toBeCloseTo(0, 6);
    expect(box.max.x - box.min.x).toBeCloseTo(1, 6); // the length is now along x and spans the unit footprint
    expect(box.max.z - box.min.z).toBeCloseTo(0.5, 6);
    // after the instance scale (footprint 0.3 m, height 0.16 m) the height is 0.5 / 2 of the 0.3 m length
    expect(box.max.y * 0.16).toBeCloseTo((0.5 / 2) * 0.3, 6);
  });

  it('does not touch the source geometry', () => {
    const raw = new BoxGeometry(1, 1, 1);
    fitModel(raw, { forward: 'x', flip: true }, 0.2, 0.2);
    raw.computeBoundingBox();
    expect(raw.boundingBox!.max.x).toBeCloseTo(0.5, 6);
  });
});

describe('model files (Blender build)', () => {
  it('each GLB parses, has colored meshes (one per editable part) and stays under its triangle budget', async () => {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const { readFileSync } = await import('node:fs');
    for (const [kind, spec] of Object.entries(MODELS)) {
      const bytes = readFileSync(join(MODELS_DIR, `${spec.file}.glb`));
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const gltf = await new Promise<{ scene: { traverse(cb: (o: unknown) => void): void } }>((resolve, reject) =>
        new GLTFLoader().parse(buffer as ArrayBuffer, '', resolve as never, reject),
      );
      const meshes: { geometry: { attributes: Record<string, unknown>; index: { count: number } | null; getAttribute(n: string): { count: number } } }[] = [];
      gltf.scene.traverse((o) => {
        if ((o as { isMesh?: boolean }).isMesh) meshes.push(o as never);
      });
      expect(meshes.length, kind).toBeGreaterThanOrEqual(1);
      let tris = 0;
      for (const { geometry: g } of meshes) {
        expect('color' in g.attributes, `${kind} has vertex colors`).toBe(true);
        tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
      }
      expect(tris, kind).toBeLessThanOrEqual(11000);
    }
  });
});

describe('body variants', () => {
  it('spreads the slots of a kind over its models and keeps other kinds on one', () => {
    expect(MODEL_VARIANTS.car).toEqual(['car_sedan', 'car_suv', 'car_city']);
    for (const f of MODEL_VARIANTS.car!) expect(MODELS[f]).toBeDefined();
    expect([0, 1, 2, 3, 4, 5].map((s) => variantOf('car', s))).toEqual([0, 1, 2, 3, 0, 1]);
    expect(MODEL_VARIANTS.tree).toHaveLength(5);
    for (const f of [...MODEL_VARIANTS.tree!, ...MODEL_VARIANTS.conifer!]) expect(MODELS[f]).toBeDefined();
    expect(variantOf('bush', 7)).toBe(0);
    expect([0, 1, 2, 3, 4, 5, 6].map((s) => variantOf('tree', s))).toEqual([0, 1, 2, 3, 4, 5, 0]);
    expect(variantOf('car', -1)).toBe(3);
  });
});

describe('city building models', () => {
  it('fitBuildingModel makes a unit box: base at 0, centred, longest side 1, height 1', () => {
    const g = fitBuildingModel(new BoxGeometry(2, 9, 1).translate(5, 3, -2));
    const box = g.boundingBox!;
    expect(box.min.y).toBeCloseTo(0);
    expect(box.max.y).toBeCloseTo(1);
    expect(box.max.x - box.min.x).toBeCloseTo(1);
    expect((box.max.x + box.min.x) / 2).toBeCloseTo(0);
    expect((box.max.z + box.min.z) / 2).toBeCloseTo(0);
  });
});

describe('buildingModelsOf on a base plan (14-base-plans 8.7)', () => {
  it('swaps the house, villa and warehouse boxes for authored models only on a plan', async () => {
    const { buildingModelsOf } = await import('./model-catalog');
    expect(buildingModelsOf('neon-nocturne')[1]).toBeUndefined();
    const planned = buildingModelsOf('neon-nocturne', true);
    expect([planned[1], planned[5], planned[6]]).toEqual(['city_brownstone', 'city_townhouse_row', 'city_loft']);
    expect(planned[8]).toBeUndefined(); // the pagoda stays procedural
  });
});
