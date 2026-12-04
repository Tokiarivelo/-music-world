/**
 * The tour line of a world without a town (V01, `engine/tour.ts`): a glowing ring round the world and a short train of
 * pods that runs on it. Teal rail and yellow submarine pods in a sea world, violet rail and silver gondola pods over a
 * sky, air or space world. Two draw calls; the pods move from the pure `tourHead`, so a seek shows the same picture.
 */
import { CapsuleGeometry, Color, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, TorusGeometry, Vector3 } from 'three';
import { tourFrame, tourHead, type Tour } from '@/engine/tour';

const PODS = 3;
/** Gap between two pods, in pod lengths. */
const POD_STEP = 1.25;
const LOOK: Readonly<Record<Tour['domain'], { rail: string; pod: string; glow: number }>> = {
  sea: { rail: '#35e0c8', pod: '#ffcf3a', glow: 0.9 },
  sky: { rail: '#b88cff', pod: '#e8eefc', glow: 0.7 },
};

export class TourView {
  readonly object = new Object3D();
  private readonly pods: InstancedMesh;
  private readonly ring: Mesh;
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly pos = new Vector3();
  private readonly one = new Vector3(1, 1, 1);
  private readonly axis = new Vector3(0, 1, 0);
  private lastT = Number.NaN;

  constructor(private readonly tour: Tour) {
    this.object.name = 'tour';
    const look = LOOK[tour.domain];
    const rail = new MeshStandardMaterial({ color: new Color(look.rail), emissive: new Color(look.rail), emissiveIntensity: look.glow, roughness: 0.4 });
    const pod = new MeshStandardMaterial({ color: new Color(look.pod), emissive: new Color(look.pod), emissiveIntensity: 0.12, roughness: 0.35, metalness: 0.2 });
    this.materials.push(rail, pod);
    const ringGeometry = new TorusGeometry(tour.radius, tour.carLength * 0.06, 6, 192);
    ringGeometry.rotateX(Math.PI / 2);
    ringGeometry.translate(0, tour.height - tour.carLength * 0.05, 0);
    this.ring = new Mesh(ringGeometry, rail);
    this.ring.name = 'tour:ring';
    this.ring.frustumCulled = false;
    const podGeometry = new CapsuleGeometry(tour.carLength * 0.2, tour.carLength * 0.6, 4, 12);
    podGeometry.rotateZ(Math.PI / 2); // the long axis along x, the way the pod runs
    this.pods = new InstancedMesh(podGeometry, pod, PODS);
    this.pods.name = 'tour:pods';
    this.pods.frustumCulled = false;
    this.object.add(this.ring, this.pods);
  }

  drawCalls(): number {
    return 2;
  }

  update(t: number): void {
    if (t === this.lastT) return;
    this.lastT = t;
    const head = tourHead(this.tour, t);
    for (let i = 0; i < PODS; i += 1) {
      const f = tourFrame(this.tour, head - i * POD_STEP * this.tour.carLength);
      this.q.setFromAxisAngle(this.axis, -f.angle);
      this.pods.setMatrixAt(i, this.m.compose(this.pos.set(f.x, this.tour.height, f.z), this.q, this.one));
    }
    this.pods.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.ring.geometry.dispose();
    this.pods.geometry.dispose();
    this.pods.dispose();
    for (const m of this.materials) m.dispose();
  }
}
