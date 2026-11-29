/**
 * Enchanted atmosphere (I41): drifting fairy lights and low mist over a realm (a land world whose objects grow in
 * patches, `worldPlanKind` = realm). Two draw calls. Every position is a pure function of the song time, so a seek
 * lands where playing would have been; other worlds get an empty group.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  PlaneGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { cityFront, worldSize } from '@/engine/city';
import { templateKeepsPlate } from '@/engine/town';
import { hashSeed, mulberry32 } from '@/engine/prng';
import type { SpawnPlan } from '@/engine/spawn-plan';
import type { WorldState } from '@/engine/world-state';
import type { WorldTemplate } from '@/engine/types';

/** Every land world that stands on the ground of its environment (not the default plate, not the sea) gets fairy lights and mist. */
function hasGroundGlow(template: WorldTemplate): boolean {
  return template.fx.environment !== 'underwater' && !templateKeepsPlate(template);
}
import type { WorldView } from './world-view';

const LIGHT_COUNT = 24;
const MIST_COUNT = 6;
/** A uniformly random point of the disc of radius `r` (never the corners of a square). */
function inDisc(rng: () => number, r: number): [number, number] {
  const a = rng() * Math.PI * 2;
  const d = Math.sqrt(rng()) * r;
  return [Math.cos(a) * d, Math.sin(a) * d];
}

const LIGHT_VERTEX = /* glsl */ `
attribute vec3 color;
attribute float flicker;
attribute float aR; // distance of the light from the centre of the world
uniform float uFront; // radius the world has reached: the lights appear as it grows
uniform float uTime;
uniform float uPixel;
varying vec3 vColor;
varying float vGlow;
void main() {
  vColor = color;
  vGlow = 0.55 + 0.45 * sin(uTime * (1.2 + flicker) + flicker * 40.0);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float reached = smoothstep(uFront, uFront - 4.0, aR);
  gl_PointSize = reached * min(uPixel * (0.6 + vGlow * 0.6) / max(0.2, -mv.z), 36.0);
  gl_Position = projectionMatrix * mv;
}
`;
const LIGHT_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vGlow;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.0, d);
  gl_FragColor = vec4(vColor * (0.6 + vGlow), a * a);
}
`;
const MIST_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;
const MIST_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.1, d);
  gl_FragColor = vec4(uColor, a * a * 0.12);
}
`;

export class RealmGlowView implements WorldView {
  readonly object = new Group();
  private readonly home: Float32Array;
  private readonly lights?: Points<BufferGeometry, ShaderMaterial>;
  private readonly mist?: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly mistBase: Array<{ x: number; z: number; r: number; speed: number; phase: number }> = [];
  private readonly size: number;
  private duration = 1;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  private readonly pos = new Vector3();
  private readonly sc = new Vector3();

  constructor(plan: SpawnPlan) {
    this.object.name = 'realm-glow';
    this.size = worldSize(plan.template);
    this.home = new Float32Array(LIGHT_COUNT * 3);
    if (!hasGroundGlow(plan.template)) return;
    this.duration = Math.max(1, plan.durationSec);
    const rng = mulberry32(hashSeed(plan.seed, 'realm-glow'));
    const half = this.size / 2;
    const palette = plan.template.palette;
    const tints = [palette.accent, palette.secondary, palette.primary, '#fff2c8'].map((c) => new Color(c));

    const positions = new Float32Array(LIGHT_COUNT * 3);
    const colors = new Float32Array(LIGHT_COUNT * 3);
    const flicker = new Float32Array(LIGHT_COUNT);
    const radius = new Float32Array(LIGHT_COUNT);
    for (let i = 0; i < LIGHT_COUNT; i += 1) {
      // Spread over the whole disc of the world, not a square at its centre.
      const [x, z] = inDisc(rng, half * 0.98);
      this.home[i * 3] = x;
      this.home[i * 3 + 1] = 0.15 + rng() * Math.min(2.5, this.size * 0.03);
      radius[i] = Math.hypot(x, z);
      this.home[i * 3 + 2] = z;
      const tint = tints[Math.floor(rng() * tints.length)]!;
      colors.set([tint.r, tint.g, tint.b], i * 3);
      flicker[i] = rng();
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setAttribute('flicker', new BufferAttribute(flicker, 1));
    geometry.setAttribute('aR', new BufferAttribute(radius, 1));
    const material = new ShaderMaterial({
      vertexShader: LIGHT_VERTEX,
      fragmentShader: LIGHT_FRAGMENT,
      uniforms: { uTime: { value: 0 }, uFront: { value: 0 }, uPixel: { value: 14 * Math.max(1, this.size / 12) } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.lights = new Points(geometry, material);
    this.lights.frustumCulled = false;
    this.lights.renderOrder = 4;
    this.object.add(this.lights);

    const mist = new Color(palette.primary).lerp(new Color('#ffffff'), 0.55);
    this.mist = new InstancedMesh(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        vertexShader: MIST_VERTEX,
        fragmentShader: MIST_FRAGMENT,
        uniforms: { uColor: { value: mist } },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
      MIST_COUNT,
    );
    this.mist.frustumCulled = false;
    this.mist.renderOrder = 3;
    for (let i = 0; i < MIST_COUNT; i += 1) {
      const [mx, mz] = inDisc(rng, half * 0.95);
      this.mistBase.push({ x: mx, z: mz, r: half * (0.12 + rng() * 0.2), speed: 0.03 + rng() * 0.05, phase: rng() * 6.28 });
    }
    this.object.add(this.mist);
    this.update({ t: 0 } as WorldState);
  }

  /** Radius of the part of the world that exists at time `t`: the same front as the town. */
  private front(t: number): number {
    return cityFront({ maxRadius: this.size / 2 }, t, this.duration);
  }

  update(state: WorldState): void {
    const t = state.t;
    if (this.lights) {
      const attr = this.lights.geometry.getAttribute('position') as BufferAttribute;
      const a = attr.array as Float32Array;
      for (let i = 0; i < LIGHT_COUNT; i += 1) {
        const k = i * 3;
        const ph = i * 1.618;
        a[k] = this.home[k]! + Math.sin(t * 0.21 + ph) * this.size * 0.07;
        a[k + 1] = this.home[k + 1]! + Math.sin(t * 0.33 + ph * 2) * 0.35;
        a[k + 2] = this.home[k + 2]! + Math.cos(t * 0.17 + ph) * this.size * 0.07;
      }
      attr.needsUpdate = true;
      this.lights.material.uniforms.uTime!.value = t;
      this.lights.material.uniforms.uFront!.value = this.front(t);
    }
    if (this.mist) {
      for (let i = 0; i < MIST_COUNT; i += 1) {
        const b = this.mistBase[i]!;
        this.pos.set(b.x + Math.sin(t * b.speed + b.phase) * b.r * 0.6, 0.35 + 0.15 * Math.sin(t * 0.1 + b.phase), b.z + Math.cos(t * b.speed * 0.8 + b.phase) * b.r * 0.6);
        // A patch of mist appears when the growing world reaches it.
        const grown = Math.min(1, Math.max(0, (this.front(t) - Math.hypot(b.x, b.z)) / 4));
        this.sc.set(b.r * 2.4 * grown, b.r * 2.4 * grown, 1);
        this.m.compose(this.pos, this.q, this.sc);
        this.mist.setMatrixAt(i, this.m);
      }
      this.mist.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.object.traverse((o: Object3D) => {
      const mesh = o as Mesh;
      mesh.geometry?.dispose();
      (mesh.material as ShaderMaterial | undefined)?.dispose();
    });
  }
}
