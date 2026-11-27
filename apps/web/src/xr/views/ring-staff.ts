/**
 * The staff as a barrier: in the world of a template (every template but the default plate) the five lines of the staff
 * run round the circle of the world that grows with the music (`cityFront`), the notes travel round it to the playhead
 * and leave one by one to build the world. In the last seconds the lines rise above the mountains and break up into
 * fluorescent fireflies of every colour that scatter over the town and the world.
 *
 * View only and pure in the song time: a seek gives the same picture. The lines are one merged geometry scaled by the
 * radius (so one draw call each for the line and its glow), the fireflies are GPU points moved in the vertex shader.
 */
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Points,
  RingGeometry,
  ShaderMaterial,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cityFront, worldSize } from '@/engine/city';
import { hashSeed, mulberry32 } from '@/engine/prng';
import type { SpawnPlan } from '@/engine/spawn-plan';
import { staffPoint } from '@/engine/staff';
import { CLEF_SCALE } from '../constants';
import { bravuraGeometry } from '../glyphs/glyph-geometry';

/** Share of the world radius the lines have at the end, and how high they climb (above the mountains), in world radii. */
const RISE_HEIGHT = 0.3;
/** Rest height of the bottom line, in world radii: above the houses, the trees and the towers, whatever they are. */
const REST_HEIGHT = 0.14;
/** The ring stays inside the mountains. */
const MAX_RADIUS = 0.97;
/** Seconds before the end when the lines start to rise, and when they break up. */
const RISE_SEC = 9;
const BURST_BEFORE_END_SEC = 3;
/** Angle of the playhead on the ring (radians), and the arc the upcoming notes spread over. */
const PLAYHEAD_ANGLE = Math.PI / 2;
const ARC = Math.PI * 1.7;
const FIREFLIES = 150;
const CLEFS = 4;

const FIREFLY_VERTEX = /* glsl */ `
attribute float aSeed;
attribute float aAngle;
attribute vec3 aTarget; // x, z: where it settles in the world (world radii), y: height
attribute vec3 color;
uniform float uT;
uniform float uRadius;
uniform float uBase;
uniform float uHalf;
uniform float uSize;
varying vec3 vColor;
varying float vTwinkle;
void main() {
  float q = smoothstep(0.0, 1.0, uT / (3.5 + aSeed * 5.0));
  vec3 start = vec3(cos(aAngle) * uRadius, uBase, sin(aAngle) * uRadius);
  vec3 end = vec3(aTarget.x * uHalf, aTarget.y * uHalf, aTarget.z * uHalf);
  vec3 p = mix(start, end, q);
  float ph = aSeed * 40.0;
  // A firefly never rests: it wanders over the world in slow looping paths, a little wider once it has left the ring.
  float sp = 0.5 + aSeed * 0.9;
  vec3 wander = vec3(sin(uT * 0.31 * sp + ph) + 0.5 * sin(uT * 0.77 * sp + ph * 2.3), 0.35 * sin(uT * 0.9 * sp + ph * 1.7), cos(uT * 0.27 * sp + ph * 1.3) + 0.5 * cos(uT * 0.69 * sp + ph * 0.7));
  p += wander * uHalf * (0.02 + 0.1 * q);
  vTwinkle = 0.55 + 0.45 * sin(uT * (3.0 + aSeed * 4.0) + ph);
  vColor = color;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float on = step(0.0, uT);
  // Small and capped in pixels: a few sparks of light, never a blot, however close the camera.
  gl_PointSize = on * min(uSize * (0.6 + 0.8 * aSeed) * vTwinkle * (320.0 / max(0.1, -mv.z)), 13.0);
}`;

const FIREFLY_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vTwinkle;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = exp(-d * d * 18.0);
  float halo = pow(1.0 - d, 3.0) * 0.25;
  gl_FragColor = vec4(vColor * (core * 2.0 + halo), (core + halo) * vTwinkle);
  #include <colorspace_fragment>
}`;

/** The five lines as one geometry of unit radius: a thin flat ribbon and a vertical band per line, stacked by `gap`. */
function linesGeometry(gap: number, ribbon: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let line = 0; line < 5; line += 1) {
    const y = line * gap;
    parts.push(new RingGeometry(1 - ribbon, 1, 160, 1).rotateX(-Math.PI / 2).translate(0, y, 0));
    parts.push(new CylinderGeometry(1, 1, gap * 0.06, 160, 1, true).translate(0, y, 0));
  }
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))) ?? parts[0]!;
  for (const g of parts) g.dispose();
  // Colours of the reference image: white-hot lines whose glow runs from cyan to violet to pink round the circle.
  const position = merged.getAttribute('position');
  const colors: number[] = [];
  const c = new Color();
  for (let i = 0; i < position.count; i += 1) {
    const a = (Math.atan2(position.getZ(i), position.getX(i)) / (Math.PI * 2) + 1) % 1;
    const k = a * RAMP.length;
    c.copy(RAMP[Math.floor(k) % RAMP.length]!).lerp(RAMP[(Math.floor(k) + 1) % RAMP.length]!, k - Math.floor(k));
    colors.push(c.r, c.g, c.b);
  }
  merged.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return merged;
}

const RAMP = [new Color('#5ee7ff'), new Color('#a07bff'), new Color('#ff6fd0'), new Color('#a07bff')];
/** The G clef on the staff, as in the diagonal staff (the only clef outline the project has). */
function clefGeometryOf(gap: number): BufferGeometry {
  const size = gap * CLEF_SCALE;
  const g = bravuraGeometry('gClef').toNonIndexed().scale(size, size, size).translate(0, gap, 0);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return g;
}

export class RingStaff {
  readonly object = new Group();
  /** Gap between two lines, plate metres: wide enough to read from the explore camera over a world this big. */
  readonly gap: number;
  /** `gap` over the gap of the diagonal staff: the factor that grows the glyphs and their heights. */
  readonly grow: number;
  private readonly half: number;
  private readonly duration: number;
  private readonly baseY: number;
  private readonly lines: Group;
  private readonly clefs: Mesh[] = [];
  private readonly lineMaterial: MeshBasicMaterial;
  private readonly glowMaterial: MeshBasicMaterial;
  private readonly fireflies: ShaderMaterial;
  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor(private readonly plan: SpawnPlan, color: Color) {
    this.half = worldSize(plan.template) / 2;
    this.duration = Math.max(1, plan.durationSec);
    this.baseY = plan.staff.baseY;
    this.gap = Math.max(plan.staff.lineGap, this.half * 0.016);
    this.grow = this.gap / plan.staff.lineGap;
    this.object.name = 'staff:ring';

    this.lines = new Group();
    const geometry = linesGeometry(this.gap, 0.012);
    // The line itself is white-hot with a tint of its glow; the glow carries the full colour, bright.
    this.lineMaterial = new MeshBasicMaterial({ color: new Color(1, 1, 1).lerp(color, 0.15).multiplyScalar(1.5), vertexColors: false, side: DoubleSide, transparent: true, fog: false, toneMapped: false });
    this.glowMaterial = new MeshBasicMaterial({ color: new Color(1.6, 1.6, 1.6), vertexColors: true, side: DoubleSide, transparent: true, opacity: 0.7, blending: AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const line = new Mesh(geometry, this.lineMaterial);
    const glow = new Mesh(geometry, this.glowMaterial);
    glow.scale.set(1, 2.4, 1);
    for (const mesh of [line, glow]) {
      mesh.frustumCulled = false;
      this.lines.add(mesh);
    }
    this.object.add(this.lines);
    this.disposables.push(geometry, this.lineMaterial, this.glowMaterial);

    // The clef opens the staff: four G clefs round the ring, like the start of each system, turned away from the centre.
    const clef = clefGeometryOf(this.gap);
    this.disposables.push(clef);
    for (let k = 0; k < CLEFS; k += 1) {
      const mesh = new Mesh(clef, this.lineMaterial);
      mesh.frustumCulled = false;
      this.clefs.push(mesh);
      this.object.add(mesh);
    }

    // Fireflies: start spread along the lines, settle over the whole world, each its own colour.
    const rng = mulberry32(hashSeed(plan.seed, 'fireflies'));
    const angle: number[] = [];
    const seed: number[] = [];
    const target: number[] = [];
    const colors: number[] = [];
    const hue = new Color();
    for (let i = 0; i < FIREFLIES; i += 1) {
      angle.push(rng() * Math.PI * 2);
      seed.push(rng());
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 0.95;
      target.push(Math.cos(a) * r, 0.015 + rng() * 0.12, Math.sin(a) * r);
      hue.setHSL(rng(), 1, 0.6);
      colors.push(hue.r, hue.g, hue.b);
    }
    const points = new BufferGeometry();
    points.setAttribute('position', new Float32BufferAttribute(new Array(FIREFLIES * 3).fill(0), 3));
    points.setAttribute('aAngle', new Float32BufferAttribute(angle, 1));
    points.setAttribute('aSeed', new Float32BufferAttribute(seed, 1));
    points.setAttribute('aTarget', new Float32BufferAttribute(target, 3));
    points.setAttribute('color', new Float32BufferAttribute(colors, 3));
    this.fireflies = new ShaderMaterial({
      vertexShader: FIREFLY_VERTEX,
      fragmentShader: FIREFLY_FRAGMENT,
      uniforms: { uT: { value: -1 }, uRadius: { value: this.half }, uBase: { value: 0 }, uHalf: { value: this.half }, uSize: { value: 2.8 } },
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const cloud = new Points(points, this.fireflies);
    cloud.frustumCulled = false;
    cloud.renderOrder = 3;
    this.object.add(cloud);
    this.disposables.push(points, this.fireflies);
  }

  /** Radius of the circle at time `t`: the front of the world that the music has built. */
  radiusAt(t: number): number {
    return Math.min(this.half * MAX_RADIUS, cityFront({ maxRadius: this.half }, t, this.duration));
  }

  /** 0 before the lines rise, 1 once they are above the mountains. */
  riseAt(t: number): number {
    const from = this.duration - BURST_BEFORE_END_SEC - RISE_SEC;
    const k = Math.min(1, Math.max(0, (t - from) / RISE_SEC));
    return k * k * (3 - 2 * k);
  }

  /** Seconds since the lines broke up into fireflies; negative before. */
  burstAt(t: number): number {
    return t - (this.duration - BURST_BEFORE_END_SEC);
  }

  /** Height of the bottom line at time `t`. */
  baseAt(t: number): number {
    return Math.max(this.baseY, this.half * REST_HEIGHT) + this.riseAt(t) * this.half * RISE_HEIGHT;
  }

  /** Angle on the ring of the point `u` of the staff path (the playhead is at `PLAYHEAD_ANGLE`, the far end of the staff just behind it). */
  angleOf(u: number): number {
    const head = this.plan.staff.playheadU;
    return PLAYHEAD_ANGLE + ARC * Math.min(1, Math.max(0, (u - head) / Math.max(1e-6, 1 - head)));
  }

  /** The ring point of staff position `u`, `dy` metres (diagonal-staff units) above the line, at time `t`. */
  pointAt(u: number, dy: number, t: number): { x: number; y: number; z: number } {
    const a = this.angleOf(u);
    const r = this.radiusAt(t);
    return { x: Math.cos(a) * r, y: this.baseAt(t) + dy * this.grow, z: Math.sin(a) * r };
  }

  /** Heading that turns the front of a glyph away from the centre. */
  headingOf(u: number): number {
    return Math.PI / 2 - this.angleOf(u);
  }

  /** Vertical offset of a note above its line in the diagonal staff (the part of its height that the ring keeps). */
  offsetOf(u: number, y: number): number {
    return y - staffPoint(this.plan.staff, u).y;
  }

  update(t: number, visible: boolean): void {
    this.object.visible = visible;
    if (!visible) return;
    const r = this.radiusAt(t);
    this.lines.scale.set(r, 1, r);
    this.lines.position.y = this.baseAt(t);
    this.clefs.forEach((clef, k) => {
      const a = PLAYHEAD_ANGLE + 0.3 + (k * Math.PI * 2) / CLEFS;
      clef.position.set(Math.cos(a) * r, this.baseAt(t), Math.sin(a) * r);
      clef.rotation.y = Math.PI / 2 - a;
      clef.visible = this.lineMaterial.opacity > 0.001;
    });
    const burst = this.burstAt(t);
    // The lines fade while they break up.
    const fade = 1 - Math.min(1, Math.max(0, burst / 1.2));
    this.lineMaterial.opacity = fade;
    this.glowMaterial.opacity = 0.4 * fade;
    this.lines.visible = fade > 0.001;
    const u = this.fireflies.uniforms;
    u.uT!.value = burst;
    u.uRadius!.value = r;
    u.uBase!.value = this.baseAt(t) + this.gap * 2;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.object.removeFromParent();
  }
}
