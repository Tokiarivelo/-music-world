/**
 * Objects on every horizon: a static ring of trees, bushes, rocks or reef (the static kinds of the template's scenery)
 * scattered around the plate over the whole landscape, in clumps like forests, so the world does not end at the edge of
 * the plate. View only: placed from the world seed, never read by `worldStateAt`. One InstancedMesh per kind (at most
 * `MAX_KINDS`), unlit (colors baked in the vertices), fogged with the environment. Fixed in the world like the environment and
 * scaled with the plate (`plateWidthM`), so on the table-top diorama it is a miniature backdrop.
 */
import { worldSpan } from '@/engine/city';
import { templateKeepsPlate, townClassOf } from '@/engine/town';
import {
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import { KIND_HEIGHT, RECIPE_HEIGHT } from '@/engine/constants';
import { MOVING_KINDS } from '@/engine/motion';
import { hashSeed, mulberry32, type Rng } from '@/engine/prng';
import { recipeScale } from '@/engine/recipe-scale';
import type { SpawnPlan } from '@/engine/spawn-plan';
import type { ShapeKind } from '@/engine/types';
import { IMMERSIVE_OBJECT_SCALE, IMMERSIVE_PLATE_M, KIND_FOOTPRINT, RECIPE_FOOTPRINT, ENV_GROUND_RADIUS_M, IMMERSIVE_ENV_SCALE } from '../constants';
import { roleColor } from '../palette';
import { anchorPlacement, rootScale, scaleStore, type ScaleMode } from '../scale';
import { buildShapeGeometry } from '../shapes/builtin-shapes';
import { withLitAttributes } from '../shapes/lit-geometry';
import { fitModel, hasModel, loadModelGeometry, MODELS } from '../shapes/model-catalog';
import { applyDetailMaps, applySky, isPolishedKind, loadDetailMaps, loadSkyEnvironment, polishedMaterial, TEXTURE_SET } from '../shapes/polished-materials';
import type { MeshStandardMaterial } from 'three';
import type { WorldView } from './world-view';

/** Instances over all kinds, and the most kinds drawn (one draw call each). */
export const HORIZON_BUDGET = { instances: 1600, kinds: 8 } as const;
/** Trees, bushes and rocks of a template without scenery of its own. */
const FALLBACK_KINDS: readonly ShapeKind[] = ['tree', 'conifer', 'bush'];
/** Sea creatures that swim above the seabed instead of standing on it (underwater templates only). */
const SWIMMERS: ReadonlySet<string> = new Set([
  'whale', 'shark', 'manta_ray', 'dolphin', 'jellyfish', 'fish_school', 'clownfish', 'seahorse', 'sea_turtle',
].map((n) => `recipe:${n}`));
/** Corals, sponges and anemones that form vibrant tropical reefs. */
const CORAL_KINDS: ReadonlySet<string> = new Set([
  'coral_fan', 'staghorn_coral', 'brain_coral', 'sea_anemone', 'tube_sponge', 'starfish', 'sea_urchin',
].map((n) => `recipe:${n}`));
const REEF_PALETTE: readonly string[] = [
  '#ff3b7f', '#ff6b35', '#ffbe0b', '#00f5d4', '#00bbf9', '#9d4edd', '#e0287a', '#ff8800', '#52b828',
];
/** Kinds that need the plate's own place (they are the stage, not the backdrop). */
const SKIPPED: ReadonlySet<string> = new Set(['building', 'cloud', ...MOVING_KINDS]);
/** The inner edge (m from the plate centre, in the big world): leaves an open central meadow glade for the river. */
const INNER_M = 24;
/** The ground disc is centred on the world origin, the plate 30 m off it: stay well inside. */
const OUTER_M = Math.min(ENV_GROUND_RADIUS_M * IMMERSIVE_ENV_SCALE - 60, 260);
const CLUMPS = 16;

export function horizonKinds(plan: SpawnPlan): ShapeKind[] {
  // Buildings stay on the lots of the town; trees, bushes and props go on to the horizon.
  const kinds = [...new Set(plan.template.scenery.map((s) => s.kind))].filter((k) => !SKIPPED.has(k) && townClassOf(k) !== 'building');
  return (kinds.length ? kinds : [...FALLBACK_KINDS]).slice(0, HORIZON_BUDGET.kinds);
}

function sizeOf(kind: ShapeKind, plan: SpawnPlan): { width: number; height: number } {
  const unit = rootScale('immersive', plan.template.terrain.size) * IMMERSIVE_OBJECT_SCALE;
  const scale = kind.startsWith('recipe:') ? recipeScale(plan.template, kind) : null;
  const footprint = KIND_FOOTPRINT[kind] ?? scale?.footprint ?? RECIPE_FOOTPRINT;
  const { base, extra } = KIND_HEIGHT[kind] ?? RECIPE_HEIGHT;
  const nominal = (base + extra / 2) * (scale?.heightScale ?? 1);
  return { width: footprint * unit, height: nominal * unit };
}

/** One position of the ring: clumps with gaussian spread plus a lighter uniform sprinkle, outside the plate square. */
export function horizonPosition(
  rng: Rng,
  clumps: readonly { x: number; z: number; r: number }[],
  inner = INNER_M,
  outer = OUTER_M,
): { x: number; z: number } {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    let x: number;
    let z: number;
    if (rng() < 0.7) {
      const c = clumps[Math.floor(rng() * clumps.length)]!;
      const a = rng() * Math.PI * 2;
      const d = c.r * Math.sqrt(-2 * Math.log(Math.max(1e-6, rng())));
      x = c.x + Math.cos(a) * d;
      z = c.z + Math.sin(a) * d;
    } else {
      const a = rng() * Math.PI * 2;
      const d = inner + (outer - inner) * Math.sqrt(rng());
      x = Math.cos(a) * d;
      z = Math.sin(a) * d;
    }
    const r = Math.hypot(x, z);
    // `z` is relative to the plate centre; keep out of the plate square and inside the landscape.
    if (Math.max(Math.abs(x), Math.abs(z)) >= inner && r <= outer) return { x, z };
  }
  const a = rng() * Math.PI * 2;
  return { x: Math.cos(a) * outer * 0.8, z: Math.sin(a) * outer * 0.8 };
}

/**
 * Tint of a tree, conifer or bush: the baked colors are pale pastels, so the tint pulls them to deep, varied greens
 * (broadleaf from lime to forest green with the odd autumn tree, conifers blue-green, bushes olive).
 */
export function foliageTint(kind: string, rng: Rng, target: Color): Color {
  const v = rng();
  if (kind === 'conifer') return target.setRGB(0.18 + 0.12 * v, 0.62 + 0.18 * v, 0.42 + 0.1 * rng());
  if (kind === 'bush') return target.setRGB(0.42 + 0.2 * v, 0.72 + 0.18 * v, 0.22 + 0.12 * rng());
  if (rng() < 0.08) return target.setRGB(0.95, 0.68 + 0.2 * v, 0.25); // a golden sunlit tree
  return target.setRGB(0.36 + 0.35 * v, 0.72 + 0.2 * (1 - v), 0.24 + 0.1 * rng());
}

/** Lit materials are shaded darker than unlit colours: the same lift as the structures of the world. */
const POLISH_GAIN = 1.9;
const POLISH_REFLECTION = 2.2;

export class HorizonView implements WorldView {
  readonly object = new Group();
  private readonly meshes: InstancedMesh[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly material = new MeshBasicMaterial({ vertexColors: true });
  private readonly off: () => void;
  private readonly litMaterials: MeshStandardMaterial[] = [];
  private disposed = false;
  private readonly terrainSize: number;
  private readonly template: SpawnPlan['template'];

  constructor(plan: SpawnPlan) {
    this.object.name = 'horizon';
    this.terrainSize = plan.template.terrain.size;
    this.template = plan.template;
    const kinds = templateKeepsPlate(plan.template) ? [] : horizonKinds(plan); // the default plate world is a stage; any other world goes on to the horizon
    const underwater = plan.template.fx.environment === 'underwater';
    const polished = plan.template.fx.material === 'polished';
    const rng = mulberry32(hashSeed(plan.seed, 'horizon'));
    // Without a plate the horizon starts where the world ends (a town is several plates wide), not under it.
    const inner = templateKeepsPlate(plan.template) ? INNER_M : Math.max(INNER_M, (worldSpan(plan.template) * IMMERSIVE_PLATE_M) / 2 * 1.08);
    const outer = Math.min(ENV_GROUND_RADIUS_M * IMMERSIVE_ENV_SCALE - 60, Math.max(OUTER_M, inner + 200));
    const clumps = Array.from({ length: CLUMPS }, () => {
      const a = rng() * Math.PI * 2;
      const d = inner + (outer - inner) * (0.15 + 0.8 * rng());
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: 9 + 16 * rng() };
    });
    const per = Math.floor(HORIZON_BUDGET.instances / kinds.length);
    const m = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const pos = new Vector3();
    const sc = new Vector3();
    const color = new Color();
    const roles = ['primary', 'secondary', 'accent'] as const;
    for (const kind of kinds) {
      const built = buildShapeGeometry(kind, plan.template.recipes, plan.template.palette);
      // The same lit, authored trees as the world itself (polished worlds), not flat unlit blobs.
      const lit = polished && isPolishedKind(kind);
      const geometry = lit ? withLitAttributes(built) : built;
      if (geometry !== built) built.dispose();
      this.geometries.push(geometry);
      const material = lit ? polishedMaterial(kind, geometry.hasAttribute('color'), null, POLISH_REFLECTION, undefined) : this.material;
      if (lit) this.litMaterials.push(material as MeshStandardMaterial);
      const mesh = new InstancedMesh(geometry, material, per);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      const { width, height } = sizeOf(kind, plan);
      const swims = underwater && SWIMMERS.has(kind);
      const tinted = kind.startsWith('recipe:') || !['tree', 'conifer', 'bush'].includes(kind);
      for (let i = 0; i < per; i += 1) {
        const { x, z } = horizonPosition(rng, clumps, inner, outer);
        const size = 0.7 + 0.7 * rng();
        q.setFromAxisAngle(up, rng() * Math.PI * 2);
        pos.set(x, swims ? 4 + 22 * rng() : 0, z);
        const squash = 0.85 + 0.3 * rng(); // not two trees alike: width and height vary on their own
        sc.set(width * size * squash, height * size, width * size / squash);
        m.compose(pos, q, sc);
        mesh.setMatrixAt(i, m);
        if (underwater && CORAL_KINDS.has(kind)) color.set(REEF_PALETTE[Math.floor(rng() * REEF_PALETTE.length)]!);
        else if (tinted) roleColor(plan.template.palette, roles[Math.floor(rng() * roles.length)]!, color);
        else if (lit && (kind === 'tree' || kind === 'conifer') && hasModel(kind)) color.setScalar(0.55 * (0.9 + 0.2 * rng())); // species models keep their own colours
        else foliageTint(kind, rng, color).multiplyScalar(lit ? 0.62 * POLISH_GAIN : 0.95);
        mesh.setColorAt(i, color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.meshes.push(mesh);
      this.object.add(mesh);
      if (lit && hasModel(kind)) this.useModel(kind, mesh, material as MeshStandardMaterial, width, height);
    }
    if (this.litMaterials.length > 0) {
      void loadSkyEnvironment().then((sky) => {
        if (!sky || this.disposed) return;
        for (const m of this.litMaterials) applySky(m, sky);
      });
    }
    this.apply(scaleStore.mode);
    this.off = scaleStore.subscribe((mode) => this.apply(mode));
  }

  /** Swaps the procedural fallback for the authored model of the kind, fitted like the instances of the world. */
  private useModel(kind: ShapeKind, mesh: InstancedMesh, material: MeshStandardMaterial, width: number, height: number): void {
    mesh.visible = false; // no old shape shows before (or inside) the model
    const set = TEXTURE_SET[kind];
    if (set) {
      void loadDetailMaps(set).then((maps) => {
        if (maps && !this.disposed) applyDetailMaps(material, maps);
      });
    }
    void loadModelGeometry(kind).then((raw) => {
      mesh.visible = true; // loaded, or the file could not load and the procedural shape stays
      if (!raw || this.disposed) return;
      const fitted = fitModel(raw, MODELS[kind]!, width, height);
      const geometry = withLitAttributes(fitted);
      if (geometry !== fitted) fitted.dispose();
      const old = mesh.geometry;
      mesh.geometry = geometry;
      old.dispose();
      this.geometries.push(geometry);
      material.vertexColors = geometry.hasAttribute('color');
      material.needsUpdate = true;
    });
  }

  /** Same centre and ratio as the plate: the backdrop is part of the world at whatever scale it is shown. */
  private apply(mode: ScaleMode): void {
    const at = anchorPlacement(mode);
    this.object.position.set(at.x, templateKeepsPlate(this.template) ? 0 : at.y, at.z); // on the ground: a plate world stands on a table, any other world on the ground itself
    // Horizon positions are in immersive metres around a world `span` plates wide; the diorama frames only the middle of it.
    const ts = this.terrainSize;
    this.object.scale.setScalar(rootScale(mode, ts) / rootScale('immersive', ts));
  }

  update(): void {}

  dispose(): void {
    this.disposed = true;
    this.off();
    for (const m of this.litMaterials) m.dispose();
    for (const mesh of this.meshes) mesh.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    this.material.dispose();
  }
}
