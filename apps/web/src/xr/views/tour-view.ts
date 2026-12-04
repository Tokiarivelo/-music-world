/**
 * The tour line of a world without a town (V01, `engine/tour.ts`): a glowing rail round the world and a short train of
 * authored pods (`scripts/blender/build_tour.py`: submarine, bathysphere, airship, flying saucer) that runs on it. The rail
 * is a round tube, a flat light band or a string of beads, tinted by the template palette. Until a model has loaded (or
 * when it cannot) a simple capsule stands in. The pods move from the pure `podArc`, so a seek shows the same picture.
 */
import { AdditiveBlending, BufferGeometry, CapsuleGeometry, Color, DoubleSide, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, RingGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { podArc, tourFrame, TOUR_VEHICLES, type Tour } from '@/engine/tour';
import { fitModel, loadModelGeometry, MODELS } from '../shapes/model-catalog';

const BASE_RAIL: Readonly<Record<Tour['domain'], string>> = { sea: '#35e0c8', sky: '#b88cff' };

export class TourView {
  readonly object = new Object3D();
  private readonly pods: InstancedMesh;
  private readonly podMaterial: MeshStandardMaterial;
  private readonly railMaterials: Array<MeshStandardMaterial | MeshBasicMaterial> = [];
  private readonly parts: Array<Mesh | InstancedMesh> = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly pos = new Vector3();
  private readonly one = new Vector3(1, 1, 1);
  private readonly size = new Vector3();
  private readonly axis = new Vector3(0, 1, 0);
  private lastT = Number.NaN;
  private disposed = false;
  /** Lift of the pod geometry so the guide ring runs through the model (0 for the capsule, whose middle is its origin). */
  private scale = 1;

  constructor(private readonly tour: Tour) {
    this.object.name = 'tour';
    const colour = new Color(BASE_RAIL[tour.domain]).lerp(new Color(tour.tint), 0.4);
    this.addRail(colour);
    this.podMaterial = new MeshStandardMaterial({ color: new Color('#e8eefc'), roughness: 0.4, metalness: 0.2, side: DoubleSide }); // double sided: from the cockpit the inside of the hull stays solid, no hull face pops in and out at the near plane
    this.pods = new InstancedMesh(this.placeholder(), this.podMaterial, tour.pods);
    this.pods.name = 'tour:pods';
    this.pods.frustumCulled = false;
    this.object.add(this.pods);
    void loadModelGeometry(`recipe:${tour.vehicle}`).then((raw) => {
      if (!raw || this.disposed) return;
      const spec = TOUR_VEHICLES[tour.vehicle];
      const fitted = fitModel(raw, MODELS[`recipe:${tour.vehicle}`]!, 1, 1);
      fitted.translate(0, -((spec.attach - spec.minZ) / spec.side), 0); // the guide ring runs through the model
      this.pods.geometry.dispose();
      this.pods.geometry = fitted;
      this.podMaterial.vertexColors = true;
      this.podMaterial.color.set('#ffffff');
      this.podMaterial.needsUpdate = true;
      this.scale = tour.carLength;
      this.lastT = Number.NaN;
    });
  }

  /** Capsule stand-in: unit length so it scales like a model. */
  private placeholder(): BufferGeometry {
    const g = new CapsuleGeometry(0.2, 0.6, 4, 12);
    g.rotateZ(Math.PI / 2);
    this.scale = this.tour.carLength;
    return g;
  }

  private addRail(colour: Color): void {
    const { radius, height, carLength, rail, length } = this.tour;
    const glow = (c: Color, k: number): MeshStandardMaterial => {
      const material = new MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.4 });
      this.railMaterials.push(material);
      return material;
    };
    const add = (mesh: Mesh | InstancedMesh): void => {
      mesh.frustumCulled = false;
      this.parts.push(mesh);
      this.object.add(mesh);
    };
    if (rail === 'band') {
      // a flat road of light under the pods
      const g = new RingGeometry(radius - carLength * 0.16, radius + carLength * 0.16, 192, 1);
      g.rotateX(-Math.PI / 2);
      g.translate(0, height - carLength * 0.12, 0);
      const material = new MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.55, side: DoubleSide, blending: AdditiveBlending, depthWrite: false });
      this.railMaterials.push(material);
      const mesh = new Mesh(g, material);
      mesh.name = 'tour:band';
      add(mesh);
      return;
    }
    const tube = new TorusGeometry(radius, carLength * (rail === 'beads' ? 0.015 : 0.06), 6, 192);
    tube.rotateX(Math.PI / 2);
    tube.translate(0, height - carLength * 0.12, 0);
    const ring = new Mesh(tube, glow(colour, rail === 'beads' ? 0.5 : 0.9));
    ring.name = 'tour:ring';
    add(ring);
    if (rail === 'beads') {
      const count = Math.round(length / (carLength * 0.9));
      const beads = new InstancedMesh(new SphereGeometry(carLength * 0.07, 8, 6), glow(colour, 1.4), count);
      beads.name = 'tour:beads';
      for (let i = 0; i < count; i += 1) {
        const f = tourFrame(this.tour, (i / count) * length);
        beads.setMatrixAt(i, this.m.compose(this.pos.set(f.x, height - carLength * 0.12, f.z), this.q.identity(), this.one));
      }
      beads.instanceMatrix.needsUpdate = true;
      add(beads);
    }
  }

  drawCalls(): number {
    return this.parts.length + 1;
  }

  update(t: number): void {
    if (t === this.lastT) return;
    this.lastT = t;
    for (let i = 0; i < this.tour.pods; i += 1) {
      const f = tourFrame(this.tour, podArc(this.tour, i, t));
      this.q.setFromAxisAngle(this.axis, -f.angle);
      this.pods.setMatrixAt(i, this.m.compose(this.pos.set(f.x, this.tour.height, f.z), this.q, this.size.setScalar(this.scale)));
    }
    this.pods.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.disposed = true;
    for (const part of this.parts) {
      part.geometry.dispose();
      if ((part as InstancedMesh).isInstancedMesh) (part as InstancedMesh).dispose();
    }
    this.pods.geometry.dispose();
    this.pods.dispose();
    this.podMaterial.dispose();
    for (const m of this.railMaterials) m.dispose();
  }
}
