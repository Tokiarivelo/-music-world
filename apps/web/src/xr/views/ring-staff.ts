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
import { cityFront, cityOf, templateHasCity, worldSize } from '@/engine/city';
import { GLASS_LIGHT } from '../shapes/city-materials';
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
/** Size of the lines, clefs and notes on a tiny circle, as a share of their full size: they grow with the circle up to 1. */
const MIN_STAFF_SCALE = 0.3;
/** Seconds before the end when the lines start to rise, and when they break up. */
const RISE_SEC = 9;
const BURST_BEFORE_END_SEC = 3;
/** Angle of the playhead on the ring (radians), and the arc the upcoming notes spread over. */
const PLAYHEAD_ANGLE = Math.PI / 2;
const ARC = Math.PI * 1.7;
const FIREFLIES = 140;
const CLEFS = 4;

const fireflyVertex = (pool: boolean): string => /* glsl */ `
attribute float aSeed;
attribute float aAngle;
attribute vec3 aTarget; // where it settles: a street of the town (plate metres), a little above the road
attribute vec2 aDir; // the direction of that street
attribute vec3 color;
uniform float uT;
uniform float uFree;
uniform float uSpan;
uniform float uRadius;
uniform float uBase;
uniform float uHalf;
uniform float uSize;
varying vec3 vColor;
varying float vTwinkle;
void main() {
  float q = smoothstep(0.0, 1.0, uT / (3.5 + aSeed * 5.0));
  vec3 start = vec3(cos(aAngle) * uRadius, uBase, sin(aAngle) * uRadius);
  vec3 end = aTarget;
  vec3 p = mix(start, end, q);
  float ph = aSeed * 40.0;
  // A firefly never rests, even when the song has ended (uFree runs on): it flows back and forth along its street,
  // drifting a little to the sides and up and down, each at its own pace.
  float sp = 0.5 + aSeed * 0.9;
  float along = sin(uFree * 0.23 * sp + ph) + 0.4 * sin(uFree * 0.61 * sp + ph * 2.3);
  vec2 side = vec2(-aDir.y, aDir.x);
  vec3 wander = vec3(aDir.x * along * uSpan + side.x * sin(uFree * 0.8 * sp + ph * 1.7) * 0.01, 0.05 * sin(uFree * 1.3 * sp + ph * 0.7), aDir.y * along * uSpan + side.y * sin(uFree * 0.8 * sp + ph * 1.7) * 0.01);
  p += wander * q;
  ${pool ? 'p.y = mix(p.y, 0.12, q);' : ''}
  // The pools breathe like a real firefly: they shrink almost to nothing, then swell again, each on its own beat.
  vTwinkle = ${pool ? 'pow(0.5 + 0.5 * sin(uFree * (0.7 + aSeed * 1.1) + ph * 1.3), 1.5)' : '0.55 + 0.45 * sin(uFree * (3.0 + aSeed * 4.0) + ph)'};
  vColor = color;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float on = step(0.0, uT);
  // Small and capped in pixels: a few sparks of light, never a blot, however close the camera.
  ${pool ? 'gl_PointSize = on * min(uSize * 4.6 * (0.7 + 0.6 * aSeed) * (0.12 + 0.88 * vTwinkle) * (320.0 / max(0.1, -mv.z)), 46.0);' : 'gl_PointSize = on * min(uSize * (0.6 + 0.8 * aSeed) * vTwinkle * (320.0 / max(0.1, -mv.z)), 7.0);'}
}`;

const POOL_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vTwinkle;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float a = pow(1.0 - d, 2.2) * 0.36 * (0.2 + 0.8 * vTwinkle);
  gl_FragColor = vec4(vColor * 2.2, a);
  #include <colorspace_fragment>
}`;

const FIREFLY_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vTwinkle;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = exp(-d * d * 18.0);
  float halo = pow(1.0 - d, 3.0) * 0.25;
  gl_FragColor = vec4(vColor * (core * 2.6 + halo * 1.5), (core + halo) * vTwinkle);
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
  private readonly pools: ShaderMaterial;
  private readonly disposables: Array<{ dispose(): void }> = [];
  /** Seconds the song has stood still at its end: the fireflies go on, so their time goes on with it. */
  private extra = 0;
  private lastFree = Number.NaN;
  private lastT = Number.NaN;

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
    const dir: number[] = [];
    const streets = templateHasCity(plan.template) ? cityOf(plan.template, plan.seed).streets : [];
    const colors: number[] = [];
    const hue = new Color();
    for (let i = 0; i < FIREFLIES; i += 1) {
      angle.push(rng() * Math.PI * 2);
      seed.push(rng());
      // They come down into the streets of the town, a little above the road; elsewhere they settle low over the world.
      const street = streets.length > 0 ? streets[Math.floor(rng() * streets.length)]! : null;
      const reach = this.half * 0.92;
      if (street) {
        const along = (rng() * 2 - 1) * Math.sqrt(Math.max(0, reach * reach - street.at * street.at));
        target.push(street.axis === 'x' ? along : street.at, 0.08 + rng() * 0.5, street.axis === 'x' ? street.at : along);
        dir.push(street.axis === 'x' ? 1 : 0, street.axis === 'x' ? 0 : 1);
      } else {
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * reach;
        target.push(Math.cos(a) * r, 0.1 + rng() * 0.6, Math.sin(a) * r);
        const d = rng() * Math.PI * 2;
        dir.push(Math.cos(d), Math.sin(d));
      }
      hue.setHSL(rng(), 1, 0.55); // every colour of the rainbow, fully saturated: fluorescent
      colors.push(hue.r, hue.g, hue.b);
    }
    const points = new BufferGeometry();
    points.setAttribute('position', new Float32BufferAttribute(new Array(FIREFLIES * 3).fill(0), 3));
    points.setAttribute('aAngle', new Float32BufferAttribute(angle, 1));
    points.setAttribute('aSeed', new Float32BufferAttribute(seed, 1));
    points.setAttribute('aTarget', new Float32BufferAttribute(target, 3));
    points.setAttribute('aDir', new Float32BufferAttribute(dir, 2));
    points.setAttribute('color', new Float32BufferAttribute(colors, 3));
    this.fireflies = new ShaderMaterial({
      vertexShader: fireflyVertex(false),
      fragmentShader: FIREFLY_FRAGMENT,
      uniforms: { uT: { value: -1 }, uFree: { value: 0 }, uSpan: { value: Math.max(0.6, this.half * 0.045) }, uRadius: { value: this.half }, uBase: { value: 0 }, uHalf: { value: this.half }, uSize: { value: 1.6 } },
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    // The glow they leave on the ground and in the air around them: a soft pool of light under each firefly.
    this.pools = new ShaderMaterial({
      vertexShader: fireflyVertex(true),
      fragmentShader: POOL_FRAGMENT,
      uniforms: this.fireflies.uniforms,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const glowCloud = new Points(points, this.pools);
    glowCloud.frustumCulled = false;
    glowCloud.renderOrder = 2;
    this.object.add(glowCloud);
    this.disposables.push(this.pools);
    const cloud = new Points(points, this.fireflies);
    cloud.frustumCulled = false;
    cloud.renderOrder = 3;
    this.object.add(cloud);
    this.disposables.push(points, this.fireflies);
  }

  /** Size of the staff at `t`: small on a small circle, full size on the whole world (the notes follow it). */
  scaleAt(t: number): number {
    return MIN_STAFF_SCALE + (1 - MIN_STAFF_SCALE) * Math.min(1, this.radiusAt(t) / (this.half * MAX_RADIUS));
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
    return { x: Math.cos(a) * r, y: this.baseAt(t) + dy * this.grow * this.scaleAt(t), z: Math.sin(a) * r };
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
    const k = this.scaleAt(t);
    this.lines.scale.set(r, k, r); // the five lines close up with the notes on a small circle
    this.lines.position.y = this.baseAt(t);
    this.clefs.forEach((clef, k) => {
      const a = PLAYHEAD_ANGLE + 0.3 + (k * Math.PI * 2) / CLEFS;
      clef.position.set(Math.cos(a) * r, this.baseAt(t), Math.sin(a) * r);
      clef.rotation.y = Math.PI / 2 - a;
      clef.scale.setScalar(k);
      clef.visible = this.lineMaterial.opacity > 0.001;
    });
    const burst = this.burstAt(t);
    // The lines fade while they break up.
    const fade = 1 - Math.min(1, Math.max(0, burst / 1.2));
    this.lineMaterial.opacity = fade;
    this.glowMaterial.opacity = 0.4 * fade;
    this.lines.visible = fade > 0.001;
    const u = this.fireflies.uniforms;
    u.uRadius!.value = r;
    u.uBase!.value = this.baseAt(t) + this.gap * 2;
  }

  /**
   * Called every frame, even when the song is paused or over: the fireflies and the glow of the town run on their own time,
   * so they never stop moving. Pure decoration; nothing of it feeds back into the world.
   */
  tick(t: number): void {
    const burst = this.burstAt(t);
    const free = (typeof performance === 'undefined' ? 0 : performance.now()) / 1000;
    const dt = Number.isFinite(this.lastFree) ? Math.min(0.25, Math.max(0, free - this.lastFree)) : 0;
    this.lastFree = free;
    if (t < this.duration - 1) this.extra = 0;
    else if (t === this.lastT) this.extra += dt; // standing still at the end
    this.lastT = t;
    const age = burst < 0 ? burst : burst + this.extra;
    // The town shines while they come down.
    GLASS_LIGHT.shine.value = burst < 0 ? 0 : Math.min(1, age / 6) ** 1.5;
    const u = this.fireflies.uniforms;
    u.uT!.value = age;
    u.uFree!.value = free;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.object.removeFromParent();
  }
}
