/**
 * Street lanterns of a town: cast-iron lamp posts (base, fluted shaft, collar, arm, lantern with glass, cap and finial)
 * that stand on the kerb between the crossings, one side then the other, and glow with a warm pool of light on the
 * road. A lamp appears when the growing town reaches it. Three draw calls (post, glass, light pools); pure in song time.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STREET_HALF, cityFront, type City } from '@/engine/city';
import { radialAlphaTexture } from '../glyphs/halo-texture';

const HEIGHT = 0.3;
const KERB = STREET_HALF + 0.035;
const PER_SEGMENT = 2;

const merge = (parts: BufferGeometry[]): BufferGeometry => {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))) ?? parts[0]!;
  for (const p of parts) p.dispose();
  g.deleteAttribute('uv');
  return g;
};

function postGeometry(): BufferGeometry {
  return merge([
    new CylinderGeometry(0.022, 0.03, 0.03, 10).translate(0, 0.015, 0), // plinth
    new CylinderGeometry(0.014, 0.02, 0.05, 10).translate(0, 0.055, 0), // swelling base
    new CylinderGeometry(0.007, 0.011, HEIGHT - 0.14, 10).translate(0, 0.08 + (HEIGHT - 0.14) / 2, 0), // shaft
    new CylinderGeometry(0.014, 0.014, 0.012, 10).translate(0, HEIGHT - 0.075, 0), // collar
    new CylinderGeometry(0.02, 0.012, 0.014, 10).translate(0, HEIGHT - 0.045, 0), // lantern seat
    new BoxGeometry(0.056, 0.006, 0.056).translate(0, HEIGHT - 0.01, 0), // cap rim
    new ConeGeometry(0.036, 0.034, 4).rotateY(Math.PI / 4).translate(0, HEIGHT + 0.012, 0), // roof
    new SphereGeometry(0.007, 8, 6).translate(0, HEIGHT + 0.036, 0), // finial
    // the four corner frames of the lantern
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => new BoxGeometry(0.004, 0.056, 0.004).translate(x * 0.024, HEIGHT - 0.037, z * 0.024))),
  ]);
}

function glassGeometry(): BufferGeometry {
  return new BoxGeometry(0.044, 0.05, 0.044).translate(0, HEIGHT - 0.035, 0);
}

export interface LampSpot {
  readonly x: number;
  readonly z: number;
  readonly key: number;
}

/** Where the lamps stand: on the kerb at the middle of every block side, alternating sides. Pure in the city. */
export function lampSpots(city: City): LampSpot[] {
  const lines = [...new Set(city.streets.map((s) => s.at))].sort((a, b) => a - b);
  const spots: LampSpot[] = [];
  const add = (x: number, z: number): void => {
    const key = Math.hypot(x, z);
    if (key < city.half * 0.98) spots.push({ x, z, key });
  };
  for (const at of lines) {
    lines.slice(0, -1).forEach((a, i) => {
      const b = lines[i + 1]!;
      for (let k = 0; k < PER_SEGMENT; k += 1) {
        const along = a + ((b - a) * (k + 1)) / (PER_SEGMENT + 1);
        const side = (i + k) % 2 === 0 ? 1 : -1;
        add(along, at + side * KERB); // a street along x
        add(at - side * KERB, along); // a street along z
      }
    });
  }
  return spots;
}

export class StreetLamps {
  readonly object = new Group();
  private readonly posts: InstancedMesh;
  private readonly glass: InstancedMesh;
  private readonly pools: InstancedMesh;
  private readonly spots: LampSpot[];
  private readonly m = new Matrix4();
  private readonly at = new Vector3();
  private readonly one = new Vector3(1, 1, 1);
  private readonly poolScale = new Vector3(1, 1, 1);
  private shown = -1;
  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor(private readonly city: City, private readonly durationSec: number) {
    this.object.name = 'street-lamps';
    this.spots = lampSpots(city);
    const n = Math.max(1, this.spots.length);
    const iron = new MeshBasicMaterial({ color: new Color('#1d1f24') });
    const glow = new MeshBasicMaterial({ color: new Color('#ffd58a').multiplyScalar(1.6), toneMapped: false });
    const pool = new MeshBasicMaterial({
      map: radialAlphaTexture(),
      color: new Color('#ffb85c'),
      transparent: true,
      opacity: 0.55,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const poolGeometry = new PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2).translate(0, 0.012, 0);
    this.posts = new InstancedMesh(postGeometry(), iron, n);
    this.glass = new InstancedMesh(glassGeometry(), glow, n);
    this.pools = new InstancedMesh(poolGeometry, pool, n);
    this.pools.renderOrder = 2;
    this.disposables.push(this.posts.geometry, this.glass.geometry, poolGeometry, iron, glow, pool, pool.map!);
    for (const mesh of [this.posts, this.glass, this.pools]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.object.add(mesh);
    }
    this.update(0);
  }

  /** Lamps whose distance from the centre the town has reached at time `t` shine; the others are not there yet. */
  update(t: number): void {
    const front = cityFront(this.city, t, this.durationSec);
    // Spots are ordered by street, not by distance: count the reached ones and keep them first.
    let count = 0;
    const flicker = 0.9 + 0.1 * Math.sin(t * 7.0);
    if (this.shown === front) return;
    this.shown = front;
    for (const s of this.spots) {
      if (s.key >= front) continue;
      this.at.set(s.x, 0, s.z);
      this.m.compose(this.at, IDENTITY_Q, this.one);
      this.posts.setMatrixAt(count, this.m);
      this.glass.setMatrixAt(count, this.m);
      this.poolScale.setScalar(flicker);
      this.m.compose(this.at, IDENTITY_Q, this.poolScale);
      this.pools.setMatrixAt(count, this.m);
      count += 1;
    }
    for (const mesh of [this.posts, this.glass, this.pools]) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.object.removeFromParent();
  }
}

const IDENTITY_Q = new Quaternion();
