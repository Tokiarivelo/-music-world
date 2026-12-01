/**
 * Named parts of an authored GLB (spec 13-authored-models, requirement 1). One parser (`partsOfScene`) feeds both the
 * merged geometry the runtime draws (`loadModelFile` in `model-catalog.ts`) and the parts the object editor lists, so the
 * two cannot drift. Pure data: parts carry world-space geometry and the name of their material, nothing is executed.
 */
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix4,
  Vector3,
  type BufferAttribute,
  type InterleavedBufferAttribute,
  type Material,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** The attributes the runtime keeps; the others (uv, tangents, skin) are dropped. */
const KEPT_ATTRIBUTES = ['position', 'normal', 'color'];

/** Material name prefix that follows the template palette: `mw:primary`, `mw:accent`… */
export const PALETTE_MATERIAL_PREFIX = 'mw:';

/** Node name prefix of an anchor (an empty of the GLB): `anchor:trunk_tip`, `anchor:door`… */
export const ANCHOR_PREFIX = 'anchor:';

/** One morph target (a Blender shape key) of a part: per-vertex offsets, in the same layout as the part's geometry. */
export interface PartMorph {
  readonly name: string;
  /** Offsets of the positions (world space, non-indexed), added to the base positions at weight 1. */
  readonly position: Float32Array;
  /** Offsets of the normals, or `null` when the file has none (the base normals are kept). */
  readonly normal: Float32Array | null;
}

export interface ModelPart {
  /** Name of the mesh in the GLB (unique in the list: a repeated name gets `_2`, `_3`). */
  readonly name: string;
  /** World-space, non-indexed geometry with `position`, `normal` and (when authored) `color`. */
  readonly geometry: BufferGeometry;
  /** Name of the GLB material (`mw:<role>` follows the palette), `''` when it has none. */
  readonly material: string;
  /** Base colour of the GLB material (linear), or `null` when there is none. */
  readonly baseColor: Color | null;
  /** Shape keys of the part, in the file's order (empty for most parts). */
  readonly morphs: readonly PartMorph[];
}

export interface ModelAnchor {
  readonly name: string;
  readonly position: readonly [number, number, number];
}

export interface ModelParts {
  readonly parts: readonly ModelPart[];
  /** Named points of the model (`anchor:<name>` empties), world space in the model's own frame. */
  readonly anchors: readonly ModelAnchor[];
  /** Names of the morph targets of the whole model, without duplicates, in first-seen order. */
  readonly morphNames: readonly string[];
}

interface MeshLike {
  isMesh?: boolean;
  geometry?: BufferGeometry;
  matrixWorld?: Matrix4;
  material?: Material | Material[];
  name?: string;
  morphTargetDictionary?: Record<string, number>;
}

/** Anchors of a loaded scene: every node named `anchor:<name>`, at its world position. */
export function anchorsOfScene(scene: Object3D): ModelAnchor[] {
  const anchors: ModelAnchor[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    // GLTFLoader strips `:` from node names and keeps the file's own name in `userData.name`.
    const name = typeof o.userData.name === 'string' ? o.userData.name : o.name;
    if (!name.startsWith(ANCHOR_PREFIX) || name.length === ANCHOR_PREFIX.length) return;
    const p = o.getWorldPosition(new Vector3());
    anchors.push({ name: name.slice(ANCHOR_PREFIX.length), position: [p.x, p.y, p.z] });
  });
  return anchors;
}

/** Flat xyz of an attribute, non-indexed (expanded through the geometry's index), optionally through a matrix. */
function flatten(attribute: BufferAttribute | InterleavedBufferAttribute, index: BufferAttribute | null, linear?: Matrix4): Float32Array {
  const holder = new BufferGeometry();
  holder.setAttribute('position', attribute.clone());
  if (index) holder.setIndex(index.clone());
  const flat = index ? holder.toNonIndexed().getAttribute('position') : holder.getAttribute('position');
  const v = new Vector3();
  const out = new Float32Array(flat.count * 3);
  for (let i = 0; i < flat.count; i += 1) {
    v.fromBufferAttribute(flat, i);
    if (linear) v.applyMatrix4(linear);
    out[i * 3] = v.x;
    out[i * 3 + 1] = v.y;
    out[i * 3 + 2] = v.z;
  }
  return out;
}

/** Morph targets of a mesh as flat, non-indexed, world-space offsets. `geometry` is the mesh's own (indexed) one. */
function morphsOf(mesh: MeshLike, geometry: BufferGeometry, world: Matrix4): PartMorph[] {
  const positions = geometry.morphAttributes.position;
  if (!positions || positions.length === 0) return [];
  const byIndex: string[] = [];
  for (const [name, i] of Object.entries(mesh.morphTargetDictionary ?? {})) byIndex[i] = name;
  const linear = world.clone().setPosition(0, 0, 0);
  const index = geometry.index;
  const normals = geometry.morphAttributes.normal;
  // Morph attributes are offsets when `morphTargetsRelative`, absolute targets otherwise: always keep offsets.
  const absolute = !geometry.morphTargetsRelative;
  const basePosition = absolute ? flatten(geometry.getAttribute('position'), index, linear) : null;
  const baseNormal = absolute && geometry.getAttribute('normal') ? flatten(geometry.getAttribute('normal'), index, linear) : null;
  const offsets = (attribute: BufferAttribute | InterleavedBufferAttribute, base: Float32Array | null) => {
    const out = flatten(attribute, index, linear);
    if (base) for (let k = 0; k < out.length; k += 1) out[k] = out[k]! - base[k]!;
    return out;
  };
  return positions.map((attribute, i) => ({
    name: byIndex[i] ?? `morph_${i + 1}`,
    position: offsets(attribute, basePosition),
    normal: normals?.[i] ? offsets(normals[i]!, baseNormal) : null,
  }));
}

/** Parts of a loaded scene, in scene order. Meshes with no geometry are skipped. */
export function partsOfScene(scene: Object3D): ModelPart[] {
  const parts: ModelPart[] = [];
  const seen = new Map<string, number>();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const mesh = o as MeshLike;
    if (!mesh.isMesh || !mesh.geometry || !mesh.matrixWorld) return;
    const morphs = morphsOf(mesh, mesh.geometry, mesh.matrixWorld);
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    geometry.morphAttributes = {};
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
      morphs,
    });
  });
  return parts;
}

/** Parts, anchors and morph names of a scene, or `null` when it has no mesh. */
export function modelPartsOf(scene: Object3D): ModelParts | null {
  const parts = partsOfScene(scene);
  if (parts.length === 0) return null;
  const morphNames = [...new Set(parts.flatMap((p) => p.morphs.map((m) => m.name)))];
  return { parts, anchors: anchorsOfScene(scene), morphNames };
}

const cache = new Map<string, Promise<ModelParts | null>>();

/** An imported model (`a_<32 hex>`, docs/decisions/003-model-import.md) is served by the API, the others by `/models`. */
const ASSET_ID = /^a_[0-9a-f]{32}$/;
export const isAssetModel = (file: string): boolean => ASSET_ID.test(file);
export const modelUrl = (file: string, base = '/models'): string => (isAssetModel(file) ? `/api/models/${file}.glb` : `${base}/${file}.glb`);

/** The named parts of a GLB file in `/models`, loaded once; `null` when it cannot load. */
export function loadModelParts(file: string, base = '/models'): Promise<ModelParts | null> {
  let promise = cache.get(`${base}/${file}`);
  if (!promise) {
    promise = new GLTFLoader()
      .loadAsync(modelUrl(file, base))
      .then((gltf) => {
        return modelPartsOf(gltf.scene);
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
    .then((gltf) => modelPartsOf(gltf.scene))
    .catch(() => null);
}
