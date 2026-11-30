/**
 * Fences round the whole plot of some houses of a town (house, yard, gate on the street side). Two instanced meshes
 * (the rail fence and the village gate models), filled from the lots that hold a house; each piece has its own tint.
 */
import { Color, InstancedMesh, MeshStandardMaterial, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { fencedLots, lotFence, MAX_FENCED_PLOTS, townPool, type City, type Lot } from '@/engine/city';
import { fitModel, loadModelGeometry, MODELS } from '../shapes/model-catalog';

/** The kinds of boundary a plot can have: each plot picks one and keeps it on all its sides. */
const FENCE_KINDS = ['recipe:rail_fence', 'recipe:picket_fence', 'recipe:stone_wall', 'recipe:boxwood_hedge'] as const;
const GATE_KIND = 'recipe:village_gate';
const PIECES_PER_PLOT = 12;
const Y_UP = new Vector3(0, 1, 0);
/** Fence height as a share of its length (the model is 0.4 high for 1.0 long). */
const HEIGHT_PER_LENGTH = 1.1;

const hash = (n: number): number => {
  const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** The look of the fence in each template: a multiplier on the model's weathered wood (1 = the village's own look). */
function styleOf(templateId: string): readonly [number, number, number] {
  if (/haunted|kiroween|halloween/.test(templateId)) return [0.42, 0.4, 0.5]; // blackened, cold iron-grey wood
  if (/enchanted|realm|fantasy/.test(templateId)) return [1.35, 1.2, 1.5]; // pale, lilac-white timber
  return [1, 1, 1];
}

export class LotFences {
  readonly object = new Object3D();
  private readonly fenced: ReadonlySet<number>;
  private readonly pool: readonly Lot[];
  private readonly fences = new Map<string, InstancedMesh>();
  private gate: InstancedMesh | null = null;
  private signature = '';
  private disposed = false;
  private readonly style: readonly [number, number, number];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly pos = new Vector3();
  private readonly scale = new Vector3();
  private readonly color = new Color();

  constructor(city: City, templateId = '') {
    this.style = styleOf(templateId);
    this.object.name = 'lot-fences';
    this.pool = townPool(city, 'building') as readonly Lot[];
    this.fenced = fencedLots(city);
    if (this.fenced.size === 0) return;
    const kinds: ReadonlyArray<readonly [string, number]> = [...FENCE_KINDS.map((k) => [k, MAX_FENCED_PLOTS * PIECES_PER_PLOT] as const), [GATE_KIND, MAX_FENCED_PLOTS]];
    for (const [kind, capacity] of kinds) {
      void loadModelGeometry(kind).then((raw) => {
        if (!raw || this.disposed) return;
        const geometry = fitModel(raw, MODELS[kind]!, 1, 1);
        const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
        const mesh = new InstancedMesh(geometry, material, capacity);
        mesh.name = kind;
        mesh.frustumCulled = false;
        mesh.count = 0;
        if (kind === GATE_KIND) this.gate = mesh;
        else this.fences.set(kind, mesh);
        this.object.add(mesh);
        this.signature = ''; // draw what is already built
      });
    }
  }

  drawCalls(): number {
    return this.fences.size + (this.gate ? 1 : 0);
  }

  /** Draws the fences of the given lots (indices of the building pool) that are fenced. */
  update(houses: ReadonlySet<number>): void {
    if (this.fences.size === 0 && !this.gate) return;
    const wanted: number[] = [];
    for (const i of houses) if (this.fenced.has(i)) wanted.push(i);
    wanted.sort((a, b) => a - b);
    const signature = wanted.join(',');
    if (signature === this.signature) return;
    this.signature = signature;
    const counts = new Map<InstancedMesh, number>();
    for (const i of wanted) {
      const lot = this.pool[i]!;
      lotFence(lot).forEach((seg, k) => {
        // one boundary for the whole plot, drawn on all four sides; the gate always stands on the street side
        const style = FENCE_KINDS[Math.floor(hash(i * 5.3 + 1) * FENCE_KINDS.length)]!;
        const mesh = seg.gate ? this.gate : this.fences.get(style);
        if (!mesh) return;
        const n = counts.get(mesh) ?? 0;
        if (n >= mesh.instanceMatrix.count) return;
        const h = hash(i * 31 + k);
        const height = seg.length * HEIGHT_PER_LENGTH * (0.9 + 0.2 * h);
        this.q.setFromAxisAngle(Y_UP, seg.yaw);
        this.m.compose(this.pos.set(seg.x, 0, seg.z), this.q, this.scale.set(seg.length, height, seg.length));
        mesh.setMatrixAt(n, this.m);
        // each plot its own wood or paint: a warm or cool tint, lighter or darker
        const plot = hash(i * 7.7 + 2);
        this.color.setRGB((0.75 + 0.5 * plot) * this.style[0], (0.75 + 0.5 * hash(i * 3.3 + 5)) * this.style[1], (0.75 + 0.5 * hash(i * 9.1 + 8)) * this.style[2]).multiplyScalar(0.9 + 0.2 * h);
        mesh.setColorAt(n, this.color);
        counts.set(mesh, n + 1);
      });
    }
    for (const mesh of [...this.fences.values(), ...(this.gate ? [this.gate] : [])]) {
      mesh.count = counts.get(mesh) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const mesh of [...this.fences.values(), ...(this.gate ? [this.gate] : [])]) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
      mesh.dispose();
    }
  }
}
