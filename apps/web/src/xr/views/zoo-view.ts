/**
 * The zoo of a town (`engine/zoo.ts`): the models of its layout, one InstancedMesh per kind (wall, gate, pens, four
 * animals, fountain, benches), loaded from the model catalog. Static: the layout is a pure function of the estate.
 */
import { Color, InstancedMesh, Matrix4, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import type { ZooEstate } from '@/engine/city';
import { zooLayout, zooPose, zooSchedule, type ZooItem, type ZooKind, type ZooNote, type ZooTiming } from '@/engine/zoo';
import { fitModel, loadModelGeometry, MODELS } from '../shapes/model-catalog';

const Y_UP = new Vector3(0, 1, 0);
const hash = (n: number): number => {
  const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
};

interface Drawn {
  readonly mesh: InstancedMesh;
  readonly items: readonly { readonly item: ZooItem; readonly timing: ZooTiming }[];
}

export class ZooView {
  readonly object = new Object3D();
  private readonly meshes: InstancedMesh[] = [];
  private readonly drawn: Drawn[] = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly pos = new Vector3();
  private readonly scl = new Vector3();
  private lastT = Number.NaN;
  private disposed = false;

  /** The zoo is built by the notes: `notes` are the notes of the song (landing time and instrument). */
  constructor(zoo: ZooEstate, notes: readonly ZooNote[]) {
    this.object.name = 'zoo';
    const layout = zooLayout(zoo);
    const schedule = zooSchedule(layout, notes);
    const byKind = new Map<ZooKind, { item: ZooItem; timing: ZooTiming }[]>();
    layout.forEach((item, i) => byKind.set(item.kind, [...(byKind.get(item.kind) ?? []), { item, timing: schedule[i]! }]));
    const color = new Color();
    for (const [kind, items] of byKind) {
      const key = `recipe:${kind}`;
      void loadModelGeometry(key).then((raw) => {
        const spec = MODELS[key];
        if (!raw || !spec || this.disposed) return;
        const geometry = fitModel(raw, spec, 1, 1);
        const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
        const mesh = new InstancedMesh(geometry, material, items.length);
        mesh.name = `zoo:${kind}`;
        mesh.frustumCulled = false;
        items.forEach(({ item: it }, i) => {
          // every piece a little different: lighter or darker, warmer or cooler
          const h = hash(it.x * 91 + it.z * 37 + i);
          mesh.setColorAt(i, color.setRGB(0.85 + 0.3 * h, 0.85 + 0.3 * hash(h * 7 + 1), 0.85 + 0.3 * hash(h * 13 + 2)));
        });
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        this.meshes.push(mesh);
        this.drawn.push({ mesh, items });
        this.lastT = Number.NaN; // draw the pieces at the current time
        this.object.add(mesh);
      });
    }
  }

  /** Grows the pieces the music has built by `t`, and hops each animal on the notes of its instrument. */
  update(t: number): void {
    if (t === this.lastT) return;
    this.lastT = t;
    for (const { mesh, items } of this.drawn) {
      items.forEach(({ item, timing }, i) => {
        const { grow, lift } = zooPose(timing, t);
        this.q.setFromAxisAngle(Y_UP, item.yaw);
        this.m.compose(this.pos.set(item.x, lift, item.z), this.q, this.scl.setScalar(Math.max(1e-4, item.size * grow)));
        mesh.setMatrixAt(i, this.m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  drawCalls(): number {
    return this.meshes.length;
  }

  dispose(): void {
    this.disposed = true;
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
      mesh.dispose();
    }
  }
}
