/**
 * The car the ride view drives (R7.3): an open roadster, top down, with a full cockpit (`scripts/blender/build_ride_car.py`,
 * `ride_roadster.glb`), drawn in place of the ridden street car (`ride-car.ts`). A closed car is invisible from inside (its
 * shell has front faces only), so the driver saw neither the wheel nor the seats; this one is open and has a real tub.
 * The group lives in plate space (a child of the scene root) and follows the route, so it is a pure function of the song
 * time like the car itself. Until the file has loaded (or when it cannot load) nothing is drawn and the street car stays.
 */
import { Group, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const FILE = '/models/ride_roadster.glb';
/** The driver's eye in the model, three.js axes (x left, y up, z forward), metres: `DRIVER_EYE` of the build script. */
const DRIVER_EYE = { x: 0.36, y: 1.1, z: -0.35 };
/** The eye height above the road the route uses, in metres of the model (`CAR_EYE` in `engine/ride.ts` is 1.1 m of a 4.26 m car). */
const EYE_METRES = 1.1;

export class RideCockpit {
  readonly object = new Group();
  private readonly model = new Group();
  private readonly material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, emissive: 0x161616 }) // a little self light: the cockpit sits in the shadow of its own doors;
  private loaded = false;
  private disposed = false;

  constructor() {
    this.object.name = 'ride-cockpit';
    this.object.visible = false;
    this.model.position.set(-DRIVER_EYE.x, -DRIVER_EYE.y, -DRIVER_EYE.z);
    this.object.add(this.model);
    new GLTFLoader()
      .loadAsync(FILE)
      .then((gltf) => {
        if (this.disposed) return;
        gltf.scene.traverse((o: Object3D) => {
          if (o instanceof Mesh) {
            (o.material as MeshStandardMaterial).dispose?.();
            o.material = this.material;
            o.frustumCulled = false;
          }
        });
        this.model.add(gltf.scene);
        this.loaded = true;
      })
      .catch(() => undefined); // no roadster: the street car stays in view
  }

  /** Whether the roadster can be drawn (the host hides the street car only then). */
  get ready(): boolean {
    return this.loaded;
  }

  /** Puts the roadster so its driver's eye is at `eye` (plate units) facing (hx, hz); `eyeHeight` is the eye above the road in plate units. Null hides it. */
  update(eye: { x: number; y: number; z: number; hx: number; hz: number } | null, eyeHeight: number): void {
    this.object.visible = eye !== null && this.loaded;
    if (!eye) return;
    this.object.position.set(eye.x, eye.y, eye.z);
    this.object.rotation.y = Math.atan2(eye.hx, eye.hz);
    this.object.scale.setScalar(eyeHeight / EYE_METRES);
  }

  dispose(): void {
    this.disposed = true;
    this.model.traverse((o: Object3D) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
    this.material.dispose();
    this.object.removeFromParent();
  }
}
