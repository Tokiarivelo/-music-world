/**
 * The transit of a city: elevated metro lines with trains that serve their stations, and a cable car across the roofs.
 * Static geometry (viaducts, pylons, cables) is one mesh. The rolling stock are authored models (`build_transit.py`):
 * a metro train is a cab car at each end of a middle car, a cabin hangs from its sheave carriage on the rope. Until a
 * model has loaded (or when it cannot) a simple procedural body stands in. Everything moves from the pure functions of
 * `engine/transit.ts`, so a seek or a pause shows the same picture.
 */
import { Color, DoubleSide, Euler, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { City } from '@/engine/city';
import { cabinAt, cableCar, CAR_LENGTH, loopFrame, loopTrainAt, LOOP_TRAINS, metroLines, metroLoop, trainAt, type CableCar, type LoopLine, type RailLine } from '@/engine/transit';
import { fitModel, loadModelGeometry, MODELS } from '../shapes/model-catalog';
import type { PartPalette } from '../shapes/node-builder';
import type { ShapeRecipe } from '../shapes/recipe-builder';
import { cabinFromRecipe, tieFromRecipe, trainFromRecipe } from '../shapes/transit-recipes';
import { buildCabinGeometry, buildTrainGeometry, buildTransitGeometry, CABIN_COLORS, LINE_COLOR, loopTieMatrices, tieMatrices } from '../shapes/transit-geometry';

export interface TransitOptions {
  /** Metro lines (a literal city); the cable car is in every town and city. */
  readonly metro: boolean;
  /** Recipes of the template: a `train` or a `cabin` replaces the built-in shape (and the authored model). */
  readonly recipes?: readonly ShapeRecipe[];
  readonly palette?: PartPalette;
}

/** Length of a cabin (plate metres), so the hanging cabin with its carrier is about 0.22 high. */
const CABIN_SIZE = 0.18;
/** The paint of each line on the authored cars (the livery colours are in the model): line A as made, line B a little greener. */
const LINE_TINT: Readonly<Record<'A' | 'B' | 'C', Color>> = { A: new Color(1, 1, 1), B: new Color(0.8, 1, 0.9), C: new Color(0.85, 0.92, 1) };

export class TransitView {
  readonly object = new Object3D();
  private readonly lines: readonly RailLine[];
  private readonly loops: readonly LoopLine[];
  private readonly car: CableCar | null;
  private readonly material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, side: DoubleSide }); // double sided: the passenger's eye sits inside a cab, its hull must stay solid there
  private readonly meshes: Array<Mesh | InstancedMesh> = [];
  private readonly trains: Array<{ id: RailLine['id']; line?: RailLine; loop?: LoopLine; index: number }> = [];
  private placeholderTrains: InstancedMesh | null = null;
  private placeholderCabins: InstancedMesh | null = null;
  private heads: InstancedMesh | null = null;
  private cars: InstancedMesh | null = null;
  private cabins: InstancedMesh | null = null;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly pos = new Vector3();
  private readonly one = new Vector3(1, 1, 1);
  private readonly scale = new Vector3();
  private readonly axis = new Vector3(0, 1, 0);
  private readonly tilt = new Euler();
  private lastT = Number.NaN;
  private disposed = false;
  /** Scale of the metro and the cable car of this city (`City.transitScale`). */
  private readonly k: number;

  constructor(city: City, options: TransitOptions) {
    this.object.name = 'transit';
    this.k = city.transitScale;
    this.lines = options.metro ? metroLines(city) : [];
    const loop = options.metro ? metroLoop(city) : null;
    this.loops = loop ? [loop] : [];
    this.car = cableCar(city);
    if (this.lines.length === 0 && this.loops.length === 0 && !this.car) return;
    const tie = this.lines.length > 0 || this.loops.length > 0 ? tieFromRecipe(options.recipes ?? [], options.palette) : null;
    const fixed = new Mesh(buildTransitGeometry(this.lines, this.car, this.k, city.rail, !tie, this.loops), this.material);
    fixed.name = 'transit:fixed';
    fixed.frustumCulled = false;
    this.add(fixed);
    if (tie) this.addTies(tie, city);
    for (const line of this.lines) for (const index of [0, 1]) this.trains.push({ id: line.id, line, index });
    for (const l of this.loops) for (let index = 0; index < LOOP_TRAINS; index += 1) this.trains.push({ id: l.id, loop: l, index });
    if (this.trains.length > 0) {
      const edited = trainFromRecipe(options.recipes ?? [], options.palette);
      this.placeholderTrains = new InstancedMesh(edited ?? buildTrainGeometry(), this.material, this.trains.length);
      this.placeholderTrains.name = 'transit:trains';
      this.placeholderTrains.frustumCulled = false;
      this.trains.forEach(({ id }, i) => this.placeholderTrains!.setColorAt(i, LINE_COLOR[id]));
      this.add(this.placeholderTrains);
      if (!edited) void Promise.all([loadModelGeometry('recipe:metro_head'), loadModelGeometry('recipe:metro_car')]).then(([head, car]) => {
        if (!head || !car || this.disposed) return;
        const count = this.trains.length;
        this.heads = this.stock('transit:heads', fit(head, 'recipe:metro_head'), count * 2);
        this.cars = this.stock('transit:cars', fit(car, 'recipe:metro_car'), count);
        this.trains.forEach(({ id }, i) => {
          for (const mesh of [this.heads!, this.cars!]) {
            if (mesh === this.heads) {
              mesh.setColorAt(i * 2, LINE_TINT[id]);
              mesh.setColorAt(i * 2 + 1, LINE_TINT[id]);
            } else mesh.setColorAt(i, LINE_TINT[id]);
          }
        });
        this.hide(this.placeholderTrains);
        this.lastT = Number.NaN;
      });
    }
    if (this.car) {
      const editedCabin = cabinFromRecipe(options.recipes ?? [], options.palette);
      this.placeholderCabins = new InstancedMesh(editedCabin ?? buildCabinGeometry(), this.material, 2);
      this.placeholderCabins.name = 'transit:cabins';
      this.placeholderCabins.frustumCulled = false;
      CABIN_COLORS.forEach((c, i) => this.placeholderCabins!.setColorAt(i, c));
      this.add(this.placeholderCabins);
      if (!editedCabin) void loadModelGeometry('recipe:cable_cabin').then((raw) => {
        if (!raw || this.disposed) return;
        const geometry = fit(raw, 'recipe:cable_cabin');
        geometry.computeBoundingBox();
        geometry.translate(0, -geometry.boundingBox!.max.y, 0); // the top of the carriage (on the rope) is the origin
        this.cabins = this.stock('transit:cabin-models', geometry, 2);
        for (const i of [0, 1]) this.cabins.setColorAt(i, new Color(1, 1, 1));
        this.hide(this.placeholderCabins);
        this.lastT = Number.NaN;
      });
    }
  }

  /** The sleepers of the `rail_tie` recipe: one instanced draw call for every line. */
  private addTies(geometry: BufferGeometry, city: City): void {
    const all = [...this.lines.flatMap((line) => tieMatrices(line, city.rail, this.k).map((t) => ({ ...t, yaw: 0 }))), ...this.loops.flatMap((l) => loopTieMatrices(l, city.rail, this.k))];
    const mesh = new InstancedMesh(geometry, this.material, all.length);
    mesh.name = 'transit:ties';
    mesh.frustumCulled = false;
    const m = new Matrix4();
    all.forEach((t, i) => mesh.setMatrixAt(i, m.compose(new Vector3(t.x, t.y, t.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), t.yaw), new Vector3(t.sx, t.sy, t.sz))));
    mesh.instanceMatrix.needsUpdate = true;
    this.add(mesh);
  }

  private stock(name: string, geometry: BufferGeometry, count: number): InstancedMesh {
    const mesh = new InstancedMesh(geometry, this.material, count);
    mesh.name = name;
    mesh.frustumCulled = false;
    for (let i = 0; i < count; i += 1) mesh.setColorAt(i, new Color(1, 1, 1));
    this.add(mesh);
    return mesh;
  }

  private hide(mesh: InstancedMesh | null): void {
    if (mesh) mesh.visible = false;
  }

  private add(mesh: Mesh | InstancedMesh): void {
    this.meshes.push(mesh);
    this.object.add(mesh);
  }

  drawCalls(): number {
    return this.meshes.filter((m) => m.visible).length;
  }

  update(t: number): void {
    if (t === this.lastT) return;
    this.lastT = t;
    this.trains.forEach(({ line, loop, index }, i) => {
      if (loop) {
        // On the ring the cars follow the curve: each car sits at its own arc position and turns with the track.
        const head = loopTrainAt(loop, index, t).s;
        const k = this.k;
        if (this.heads && this.cars) {
          [CAR_LENGTH * k, 0, -CAR_LENGTH * k].forEach((offset, part) => {
            const f = loopFrame(loop, head + offset);
            this.q.setFromAxisAngle(this.axis, -f.angle + (part === 2 ? Math.PI : 0));
            this.m.compose(this.pos.set(f.x, loop.height * k, f.z), this.q, this.scale.setScalar(CAR_LENGTH * k));
            if (part === 1) this.cars!.setMatrixAt(i, this.m);
            else this.heads!.setMatrixAt(i * 2 + (part === 0 ? 0 : 1), this.m);
          });
        } else if (this.placeholderTrains) {
          const f = loopFrame(loop, head);
          this.q.setFromAxisAngle(this.axis, -f.angle);
          this.m.compose(this.pos.set(f.x, loop.height * k, f.z), this.q, this.scale.setScalar(k));
          this.placeholderTrains.setMatrixAt(i, this.m);
        }
        return;
      }
      if (!line) return;
      const tr = trainAt(line, index, t);
      const along = line.axis === 'x';
      const yaw = along ? (tr.dir > 0 ? 0 : Math.PI) : tr.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      if (this.heads && this.cars) {
        // cab car in front, middle car, cab car behind turned round; the cars touch end to end
        const k = this.k;
        const front = [CAR_LENGTH * k, 0, -CAR_LENGTH * k] as const;
        front.forEach((offset, part) => {
          const u = tr.u + tr.dir * offset;
          this.q.setFromAxisAngle(this.axis, yaw + (part === 2 ? Math.PI : 0));
          this.m.compose(this.pos.set(along ? u : line.at, line.height * k, along ? line.at : u), this.q, this.scale.setScalar(CAR_LENGTH * k));
          if (part === 1) this.cars!.setMatrixAt(i, this.m);
          else this.heads!.setMatrixAt(i * 2 + (part === 0 ? 0 : 1), this.m);
        });
      } else if (this.placeholderTrains) {
        this.q.setFromAxisAngle(this.axis, yaw);
        this.m.compose(this.pos.set(along ? tr.u : line.at, line.height * this.k, along ? line.at : tr.u), this.q, this.scale.setScalar(this.k));
        this.placeholderTrains.setMatrixAt(i, this.m);
      }
    });
    for (const mesh of [this.heads, this.cars, this.placeholderTrains]) if (mesh) mesh.instanceMatrix.needsUpdate = true;
    if (this.car) {
      const target = this.cabins ?? this.placeholderCabins;
      if (target) {
        for (const index of [0, 1] as const) {
          const c = cabinAt(this.car, index, t);
          this.q.setFromEuler(this.tilt.set(c.sway, 0, c.sway * 0.6));
          this.m.compose(this.pos.set(c.x, c.y, c.z), this.q, this.scale.setScalar(this.cabins ? CABIN_SIZE * this.k : this.k));
          target.setMatrixAt(index, this.m);
        }
        target.instanceMatrix.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      if ((mesh as InstancedMesh).isInstancedMesh) (mesh as InstancedMesh).dispose();
    }
    this.material.dispose();
  }
}

/** A model fitted so its longest horizontal side is 1 (the instance scale then gives its length in plate metres). */
function fit(raw: BufferGeometry, kind: string): BufferGeometry {
  return fitModel(raw, MODELS[kind]!, 1, 1);
}
