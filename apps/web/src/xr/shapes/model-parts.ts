/**
 * Named parts of an authored GLB (spec 13-authored-models, requirement 1). One parser (`partsOfScene`) feeds both the
 * merged geometry the runtime draws (`loadModelFile` in `model-catalog.ts`) and the parts the object editor lists, so the
 * two cannot drift. Pure data: parts carry world-space geometry and the name of their material, nothing is executed.
 */
import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, type Material, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** The attributes the runtime keeps; the others (uv, tangents, skin) are dropped. */
const KEPT_ATTRIBUTES = ['position', 'normal', 'color'];

/** Material name prefix that follows the template palette: `mw:primary`, `mw:accent`… */
export const PALETTE_MATERIAL_PREFIX = 'mw:';

export interface ModelPart {
  /** Name of the mesh in the GLB (unique in the list: a repeated name gets `_2`, `_3`). */
  readonly name: string;
  /** World-space, non-indexed geometry with `position`, `normal` and (when authored) `color`. */
  readonly geometry: BufferGeometry;
  /** Name of the GLB material (`mw:<role>` follows the palette), `''` when it has none. */
  readonly material: string;
  /** Base colour of the GLB material (linear), or `null` when there is none. */
  readonly baseColor: Color | null;
}

export interface ModelAnchor {
  readonly name: string;
  readonly position: readonly [number, number, number];
}

export interface ModelParts {
  readonly parts: readonly ModelPart[];
}

interface MeshLike {
  isMesh?: boolean;
  geometry?: BufferGeometry;
  matrixWorld?: Matrix4;
  material?: Material | Material[];
  name?: string;
}

/** Parts of a loaded scene, in scene order. Meshes with no geometry are skipped. */
export function partsOfScene(scene: Object3D): ModelPart[] {
  const parts: ModelPart[] = [];
  const seen = new Map<string, number>();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const mesh = o as MeshLike;
    if (!mesh.isMesh || !mesh.geometry || !mesh.matrixWorld) return;
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    for (const name of Object.keys(geometry.attributes)) if (!KEPT_ATTRIBUTES.includes(name)) geometry.deleteAttribute(name);
    const rgb = geometry.getAttribute('color');
    if (rgb && (rgb.itemSize !== 3 || rgb.normalized || !(rgb.array instanceof Float32Array))) {
      // The exporter writes the colours of a part with a material in another layout than the others: one layout for all,
      // so the parts can be merged.
      const flat = new Float32Array(rgb.count * 3);
      for (let i = 0; i < rgb.count; i += 1) {
        flat[i * 3] = rgb.getX(i);
        flat[i * 3 + 1] = rgb.getY(i);
        flat[i * 3 + 2] = rgb.getZ(i);
      }
      geometry.setAttribute('color', new Float32BufferAttribute(flat, 3));
    }
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const base = mesh.name && mesh.name.length > 0 ? mesh.name : `part_${parts.length + 1}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    const color = (material as { color?: Color } | undefined)?.color;
    parts.push({
      name: count === 1 ? base : `${base}_${count}`,
      geometry: geometry.index ? geometry.toNonIndexed() : geometry,
      material: material?.name ?? '',
      baseColor: color ? color.clone() : null,
    });
  });
  return parts;
}

const cache = new Map<string, Promise<ModelParts | null>>();

/** The named parts of a GLB file in `/models`, loaded once; `null` when it cannot load. */
export function loadModelParts(file: string, base = '/models'): Promise<ModelParts | null> {
  let promise = cache.get(`${base}/${file}`);
  if (!promise) {
    promise = new GLTFLoader()
      .loadAsync(`${base}/${file}.glb`)
      .then((gltf) => {
        const parts = partsOfScene(gltf.scene);
        return parts.length ? { parts } : null;
      })
      .catch(() => null);
    cache.set(`${base}/${file}`, promise);
  }
  return promise;
}

/** Parse GLB bytes (tests, and later imported assets). */
export function parseModelParts(data: ArrayBuffer): Promise<ModelParts | null> {
  return new GLTFLoader()
    .parseAsync(data, '')
    .then((gltf) => {
      const parts = partsOfScene(gltf.scene);
      return parts.length ? { parts } : null;
    })
    .catch(() => null);
}
