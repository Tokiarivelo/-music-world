/**
 * Inside of the car the ride view drives (R7.3): the shell of a street car is see-through from inside, so a small set of
 * boxes gives the driver a dashboard, a steering wheel, the windscreen pillars, door cards, seat backs and the rear bench,
 * and a mirror. Shape from the photos in `docs/reference/vehicles/interior_car`: a hatchback cabin about 1.45 m wide,
 * eye 1.2 m above the road, dashboard top 0.3 m under the eye and 0.6 to 1.1 m ahead, wheel 0.45 m ahead and 0.4 m
 * under the eye, rear bench 1.2 m behind. The group lives in plate space (a child of the scene root) and follows the
 * eye of the route, so it is a pure function of the song time like the vehicle itself. Drawn only in the cab view.
 */
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry, type BufferGeometry } from 'three';

const DARK = '#1f2126';
const MID = '#3a3d44';
const SEAT = '#2c2f36';
const TRIM = '#7d8188';
/** The eye height above the road in the real car (m): the unit that turns metres into plate units. */
const EYE_METRES = 1.2;
const RENDER_ORDER = 5;

interface Part {
  readonly geometry: BufferGeometry;
  readonly colour: string;
  /** Forward, to the right, up from the eye (m). */
  readonly at: readonly [number, number, number];
  /** Rotation about the right axis (pitch, rad) and about the up axis (yaw, rad). */
  readonly pitch?: number;
  readonly yaw?: number;
}

const box = (w: number, h: number, d: number): BoxGeometry => new BoxGeometry(w, h, d); // width (right), height (up), depth (forward)

function parts(): Part[] {
  const out: Part[] = [];
  const wheel = new TorusGeometry(0.19, 0.02, 8, 24);
  out.push({ geometry: wheel, colour: TRIM, at: [0.5, 0, -0.27], pitch: -0.45 }); // steering wheel facing the driver
  out.push({ geometry: new CylinderGeometry(0.025, 0.025, 0.4, 8).rotateX(Math.PI / 2 - 0.45), colour: MID, at: [0.68, 0, -0.36] }); // column
  out.push({ geometry: box(1.45, 0.2, 0.5), colour: DARK, at: [0.9, 0, -0.5] }); // dashboard
  out.push({ geometry: box(1.45, 0.06, 0.3), colour: MID, at: [0.78, 0, -0.38] }); // its soft top
  out.push({ geometry: box(0.5, 0.14, 0.12), colour: DARK, at: [0.68, 0, -0.3] }); // instrument binnacle
  out.push({ geometry: box(0.3, 0.12, 0.08), colour: TRIM, at: [0.95, 0.35, -0.38] }); // central screen / vents
  out.push({ geometry: box(0.26, 0.07, 0.03), colour: DARK, at: [0.5, 0.1, 0.34] }); // rear-view mirror
  out.push({ geometry: box(0.02, 0.1, 0.02), colour: DARK, at: [0.55, 0.1, 0.4] });
  for (const s of [-1, 1]) {
    out.push({ geometry: box(0.04, 0.9, 0.045), colour: DARK, at: [0.55, s * 0.7, 0.18], pitch: -0.9 }); // windscreen pillar
    out.push({ geometry: box(0.06, 0.34, 1.7), colour: MID, at: [-0.1, s * 0.76, -0.45] }); // door card
    out.push({ geometry: box(0.07, 0.04, 0.5), colour: TRIM, at: [0.0, s * 0.72, -0.2] }); // armrest
    out.push({ geometry: box(0.08, 0.58, 1.1), colour: DARK, at: [-0.75, s * 0.72, -0.3] }); // rear quarter
  }
  // seats: the driver's back and headrest just behind the eye, the front passenger, the rear bench
  out.push({ geometry: box(0.5, 0.75, 0.12), colour: SEAT, at: [-0.28, 0, -0.35] });
  out.push({ geometry: box(0.24, 0.2, 0.1), colour: SEAT, at: [-0.24, 0, 0.12] });
  out.push({ geometry: box(0.5, 0.75, 0.12), colour: SEAT, at: [-0.28, 0.72, -0.35] });
  out.push({ geometry: box(0.24, 0.2, 0.1), colour: SEAT, at: [-0.24, 0.72, 0.12] });
  out.push({ geometry: box(1.35, 0.18, 0.5), colour: SEAT, at: [-1.0, 0, -0.75] }); // rear cushion
  out.push({ geometry: box(1.35, 0.55, 0.12), colour: SEAT, at: [-1.28, 0, -0.45] }); // rear back
  out.push({ geometry: box(0.28, 0.12, 0.1), colour: SEAT, at: [-1.26, -0.4, 0.0] }); // rear headrests
  out.push({ geometry: box(0.28, 0.12, 0.1), colour: SEAT, at: [-1.26, 0.4, 0.0] });
  return out;
}

export class RideCockpit {
  readonly object = new Group();
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly geometries: BufferGeometry[] = [];

  constructor() {
    this.object.name = 'ride-cockpit';
    this.object.visible = false;
    const byColour = new Map<string, MeshStandardMaterial>();
    for (const part of parts()) {
      let material = byColour.get(part.colour);
      if (!material) {
        material = new MeshStandardMaterial({ color: part.colour, roughness: 0.85, metalness: 0.05 });
        byColour.set(part.colour, material);
        this.materials.push(material);
      }
      const mesh = new Mesh(part.geometry, material);
      const [f, r, u] = part.at;
      mesh.position.set(-r, u, f); // local +z is forward, +x is the driver's left
      mesh.rotation.set(part.pitch ?? 0, part.yaw ?? 0, 0);
      mesh.frustumCulled = false;
      mesh.renderOrder = RENDER_ORDER;
      this.geometries.push(part.geometry);
      this.object.add(mesh);
    }
  }

  /** Puts the cockpit round the eye at `eye` (plate units) facing (hx, hz), for a car whose eye is `eyeHeight` plate units above the road; null hides it. */
  update(eye: { x: number; y: number; z: number; hx: number; hz: number } | null, eyeHeight: number): void {
    this.object.visible = eye !== null;
    if (!eye) return;
    this.object.position.set(eye.x, eye.y, eye.z);
    this.object.rotation.y = Math.atan2(eye.hx, eye.hz);
    this.object.scale.setScalar(eyeHeight / EYE_METRES);
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.object.removeFromParent();
  }
}
