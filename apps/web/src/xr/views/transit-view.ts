/**
 * The transit of a city: elevated metro lines with trains that serve their stations, and a cable car across the roofs.
 * Static geometry (viaducts, pylons, cables) is one mesh; each train and cabin is a small mesh moved every frame from the
 * pure functions of `engine/transit.ts`, so a seek or a pause shows the same picture.
 */
import { Euler, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import type { City } from '@/engine/city';
import { cabinAt, cableCar, metroLines, trainAt, type CableCar, type RailLine } from '@/engine/transit';
import { buildCabinGeometry, buildTrainGeometry, buildTransitGeometry, CABIN_COLORS, LINE_COLOR } from '../shapes/transit-geometry';

export interface TransitOptions {
  /** Metro lines (a literal city); the cable car is in every town and city. */
  readonly metro: boolean;
}

export class TransitView {
  readonly object = new Object3D();
  private readonly lines: readonly RailLine[];
  private readonly car: CableCar | null;
  private readonly material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 });
  private readonly meshes: Array<Mesh | InstancedMesh> = [];
  private trainMesh: InstancedMesh | null = null;
  private cabinMesh: InstancedMesh | null = null;
  private readonly trains: Array<{ line: RailLine; index: number }> = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly pos = new Vector3();
  private readonly one = new Vector3(1, 1, 1);
  private readonly tilt = new Euler();
  private readonly axis = new Vector3(0, 1, 0);
  private lastT = Number.NaN;

  constructor(city: City, options: TransitOptions) {
    this.object.name = 'transit';
    this.lines = options.metro ? metroLines(city) : [];
    this.car = cableCar(city);
    if (this.lines.length === 0 && !this.car) return;
    const fixed = new Mesh(buildTransitGeometry(this.lines, this.car), this.material);
    fixed.name = 'transit:fixed';
    fixed.frustumCulled = false;
    this.add(fixed);
    for (const line of this.lines) for (const index of [0, 1]) this.trains.push({ line, index });
    if (this.trains.length > 0) {
      // every train in one draw call: the same model, painted by the colour of its line
      this.trainMesh = new InstancedMesh(buildTrainGeometry(), this.material, this.trains.length);
      this.trainMesh.name = 'transit:trains';
      this.trainMesh.frustumCulled = false;
      this.trains.forEach(({ line }, i) => this.trainMesh!.setColorAt(i, LINE_COLOR[line.id]));
      this.add(this.trainMesh);
    }
    if (this.car) {
      this.cabinMesh = new InstancedMesh(buildCabinGeometry(), this.material, 2);
      this.cabinMesh.name = 'transit:cabins';
      this.cabinMesh.frustumCulled = false;
      CABIN_COLORS.forEach((c, i) => this.cabinMesh!.setColorAt(i, c));
      this.add(this.cabinMesh);
    }
  }

  private add(mesh: Mesh | InstancedMesh): void {
    this.meshes.push(mesh);
    this.object.add(mesh);
  }

  drawCalls(): number {
    return this.meshes.length;
  }

  update(t: number): void {
    if (t === this.lastT) return;
    this.lastT = t;
    if (this.trainMesh) {
      this.trains.forEach(({ line, index }, i) => {
        const tr = trainAt(line, index, t);
        const along = line.axis === 'x';
        // the model's head is +x: turn it to the direction of travel on the line
        this.q.setFromAxisAngle(this.axis, along ? (tr.dir > 0 ? 0 : Math.PI) : tr.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
        this.m.compose(this.pos.set(along ? tr.u : line.at, line.height, along ? line.at : tr.u), this.q, this.one);
        this.trainMesh!.setMatrixAt(i, this.m);
      });
      this.trainMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.car && this.cabinMesh) {
      for (const index of [0, 1] as const) {
        const c = cabinAt(this.car, index, t);
        this.q.setFromEuler(this.tilt.set(c.sway, 0, c.sway * 0.6));
        this.m.compose(this.pos.set(c.x, c.y, c.z), this.q, this.one);
        this.cabinMesh.setMatrixAt(index, this.m);
      }
      this.cabinMesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      if ((mesh as InstancedMesh).isInstancedMesh) (mesh as InstancedMesh).dispose();
    }
    this.material.dispose();
  }
}
