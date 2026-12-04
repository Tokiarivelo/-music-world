/**
 * Halo of the vehicle the ride view follows (V01): a pulsing ring of light round it and an arrow above, so from the
 * Explore, Walk or cinematic view one sees which vehicle is "mine". It lives in the plate space (a child of the scene
 * root), is sized from the vehicle length, and pulses from the song time, so a seek shows the same picture.
 */
import { AdditiveBlending, ConeGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';

const HALO_COLOUR = '#7cf3ff';
const RING_INNER = 0.85;
const RING_OUTER = 1.05;
/** Ring radius and arrow height, in vehicle lengths. */
const RING_RADIUS = 1.1;
const ARROW_LIFT = 1.4;
const ARROW_SIZE = 0.45;
const PULSE_HZ = 0.8;
const RENDER_ORDER = 40;

export class RideMarker {
  readonly object = new Group();
  private readonly ring: Mesh;
  private readonly arrow: Mesh;
  private readonly material = new MeshBasicMaterial({
    color: new Color(HALO_COLOUR),
    transparent: true,
    opacity: 0.8,
    blending: AdditiveBlending,
    side: DoubleSide,
    depthWrite: false,
    depthTest: false, // seen through the buildings
  });

  constructor() {
    this.object.name = 'ride-marker';
    this.object.visible = false;
    const ringGeometry = new RingGeometry(RING_INNER, RING_OUTER, 48, 1);
    ringGeometry.rotateX(-Math.PI / 2);
    this.ring = new Mesh(ringGeometry, this.material);
    const arrowGeometry = new ConeGeometry(0.5, 1, 16);
    arrowGeometry.rotateX(Math.PI); // the tip points down at the vehicle
    this.arrow = new Mesh(arrowGeometry, this.material);
    for (const mesh of [this.ring, this.arrow]) {
      mesh.frustumCulled = false;
      mesh.renderOrder = RENDER_ORDER;
      this.object.add(mesh);
    }
  }

  /** Shows the halo at `at` (plate units) round a vehicle of `size`, or hides it (`at` null). */
  update(at: { x: number; y: number; z: number } | null, size: number, t: number): void {
    this.object.visible = at !== null;
    if (!at) return;
    const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * PULSE_HZ * t);
    const radius = size * RING_RADIUS * (1 + 0.12 * pulse);
    this.ring.position.set(at.x, at.y, at.z);
    this.ring.scale.setScalar(radius);
    const arrow = size * ARROW_SIZE;
    this.arrow.scale.set(arrow, arrow, arrow);
    this.arrow.position.set(at.x, at.y + size * (ARROW_LIFT + 0.2 * pulse), at.z);
    this.material.opacity = 0.55 + 0.35 * pulse;
  }

  dispose(): void {
    this.ring.geometry.dispose();
    this.arrow.geometry.dispose();
    this.material.dispose();
    this.object.removeFromParent();
  }
}
