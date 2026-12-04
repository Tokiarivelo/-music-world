/**
 * Weather of the infinite world: a sun (or a moon on dark palettes), drifting clouds, rain, lightning and flocks of
 * birds around the viewer, all driven by `weatherAt(plan, t)` (the music), never by wall-clock time. Seven draw calls:
 * sun sprite, cloud puffs (one InstancedMesh), rain (one LineSegments animated in the vertex shader), overcast / flash
 * dome, bolt (one Line) and birds (one InstancedMesh flapping in the vertex shader). Fixed in the world like the
 * environment, scaled with it (`environmentScale`). `prefers-reduced-motion`: no flash, no flapping, still clouds.
 * Counts are the `WEATHER_BUDGET`; lower them for weaker devices without touching anything else.
 */
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Texture,
  TextureLoader,
  Vector3,
} from 'three';
import { templateHasCity } from '@/engine/city';
import { templateKeepsPlate } from '@/engine/town';
import { hashSeed, mulberry32 } from '@/engine/prng';
import type { SpawnPlan } from '@/engine/spawn-plan';
import { SKY_IDS, resolveTime, skyWeights, weatherAt, type SkyId, type Weather } from '@/engine/weather';
import type { WorldState } from '@/engine/world-state';
import { ENV_SKY_RADIUS_M } from '../constants';
import { diskAlphaTexture, radialAlphaTexture } from '../glyphs/halo-texture';
import { environmentColors } from '../palette';
import { GLASS_LIGHT } from '../shapes/city-materials';
import { environmentScale, scaleStore, type ScaleMode } from '../scale';
import { weatherStore } from '../weather-store';
import type { WorldView } from './world-view';

/** Instance and vertex counts: the whole cost of the weather, in one place. */
export const WEATHER_BUDGET = { clouds: 36, raindrops: 1400, birds: 24 } as const;
/** Number of draw calls of the weather view. */
export const WEATHER_DRAW_CALLS = 7;

const R = ENV_SKY_RADIUS_M;
const RAIN_RADIUS_M = 34;
const RAIN_HEIGHT_M = 30;
const RAIN_SPEED = 22;
const BIRD_SPAN_M = 0.9;
/** A bolt is a jagged trunk of 13 segments and three forks of 5 (the forked bolt of the reference photos). */
const BOLT_TRUNK = 13;
const BOLT_FORKS = 3;
const BOLT_FORK_LEN = 5;
const BOLT_SEGMENTS = BOLT_TRUNK + BOLT_FORKS * BOLT_FORK_LEN;

const RAIN_VERTEX = /* glsl */ `
attribute float aEnd;   // 0 = top of the streak, 1 = bottom
attribute float aSpeed;
uniform float uTime;
uniform float uSlant;
uniform float uHeight;
varying float vEnd;
void main() {
  vec3 p = position;
  float fall = uTime * aSpeed;
  p.y = mod(position.y - fall, uHeight);
  p.x += (uHeight - p.y) * uSlant;
  p.y -= aEnd * 1.1;
  vEnd = aEnd;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const RAIN_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vEnd;
void main() {
  gl_FragColor = vec4(uColor, uOpacity * (1.0 - 0.7 * vEnd));
  #include <colorspace_fragment>
}`;

const PHOTO_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const PHOTO_FRAGMENT = /* glsl */ `
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uMix;
uniform float uFlash;
uniform vec3 uHaze;
varying vec3 vDir;
const float PI = 3.14159265;
void main() {
  vec3 d = normalize(vDir);
  vec2 uv = vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5);
  vec3 col = mix(texture2D(uA, uv).rgb, texture2D(uB, uv).rgb, uMix);
  col = mix(uHaze, col, smoothstep(-0.12, 0.3, d.y)); // below and at the horizon the photo melts into the ground haze
  col += vec3(0.55, 0.62, 0.8) * uFlash * (0.4 + 0.6 * smoothstep(0.0, 0.5, d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

/** Sky photos are shared by every view of the page and loaded the first time a weight asks for them. */
const skyTextures = new Map<SkyId, Texture>();
function skyTexture(id: SkyId, base = '/sky'): Texture {
  let texture = skyTextures.get(id);
  if (!texture) {
    texture = new TextureLoader().load(`${base}/${id}.jpg`);
    texture.colorSpace = SRGBColorSpace;
    skyTextures.set(id, texture);
  }
  return texture;
}
function skyLoaded(id: SkyId): boolean {
  const image = skyTextures.get(id)?.image as { width?: number } | undefined;
  return !!image && (image.width ?? 0) > 0;
}

const BIRD_VERTEX = /* glsl */ `
attribute float aWing; // 0 on the body, rising to 1 at the wing tips
attribute vec3 color;
uniform float uTime;
uniform float uFlap;
varying vec3 vColor;
void main() {
  float phase = instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2] * 0.3;
  float beat = sin(uTime * 7.0 + phase);
  vec3 p = position;
  // The wing beats from the shoulder: the tip lags behind the elbow, and the body rises a little on the down-stroke.
  p.y += aWing * aWing * (beat * 0.55 + 0.12 - 0.25 * aWing * cos(uTime * 7.0 + phase)) * uFlap;
  p.z += aWing * 0.05 * beat * uFlap;
  p.y += 0.02 * beat * uFlap * (1.0 - aWing);
  vColor = color;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
}`;
const BIRD_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor * uColor, 1.0);
  #include <colorspace_fragment>
}`;

// A barn swallow (reference photo): glossy blue-black back, chestnut throat, buff belly, grey-brown wings, long tail streamers.
const BIRD_BACK = new Color('#1b2535');
const BIRD_BACK_LIGHT = new Color('#4a4a52');
const BIRD_BELLY = new Color('#e3c79c');
const BIRD_THROAT = new Color('#a24f2a');
const BIRD_TIP = new Color('#15171d');
const BIRD_BEAK = new Color('#e8a23a');

/**
 * Bird shape (a swallow or gull in flight): a spindle body with a rounded head, a beak, a belly paler than the back, a
 * forked tail, and wings of three parts (arm, hand and five splayed primary feathers with dark tips). About 90
 * triangles, per-vertex colour, no texture. `aWing` is 0 on the body and 1 at the wing tips: the vertex shader beats the
 * outer part most.
 */
function birdGeometry(): BufferGeometry {
  const g = new BufferGeometry();
  const s = BIRD_SPAN_M;
  const v: number[] = [];
  const w: number[] = [];
  const c: number[] = [];
  const tri = (a: readonly number[], wa: number, ca: Color, b: readonly number[], wb: number, cb: Color, d: readonly number[], wd: number, cd: Color): void => {
    v.push(...a, ...b, ...d);
    w.push(wa, wb, wd);
    c.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cd.r, cd.g, cd.b);
  };
  // Body: rings along z (head to tail), lower vertices pale, upper dark.
  const profile: Array<[number, number]> = [[0.3, 0.012], [0.24, 0.05], [0.12, 0.08], [-0.05, 0.075], [-0.2, 0.045], [-0.3, 0.018]];
  const SIDES = 6;
  const ring = (z: number, r: number, k: number): number[] => {
    const a = (k / SIDES) * Math.PI * 2;
    return [Math.cos(a) * r * s, Math.sin(a) * r * s * 0.85, z * s];
  };
  const shade = (k: number, i: number): Color => (Math.sin((k / SIDES) * Math.PI * 2) > -0.2 ? BIRD_BACK : i < 2 ? BIRD_THROAT : BIRD_BELLY);
  for (let i = 0; i < profile.length - 1; i += 1) {
    const [z0, r0] = profile[i]!;
    const [z1, r1] = profile[i + 1]!;
    for (let k = 0; k < SIDES; k += 1) {
      const cA = shade(k, i);
      const cB = shade(k + 1, i);
      tri(ring(z0, r0, k), 0, cA, ring(z1, r1, k), 0, cA, ring(z1, r1, k + 1), 0, cB);
      tri(ring(z0, r0, k), 0, cA, ring(z1, r1, k + 1), 0, cB, ring(z0, r0, k + 1), 0, cB);
    }
  }
  // Beak: a short cone at the head.
  const nose = [0, 0, 0.4 * s];
  for (let k = 0; k < 3; k += 1) {
    const a0 = (k / 3) * Math.PI * 2;
    const a1 = ((k + 1) / 3) * Math.PI * 2;
    tri(nose, 0, BIRD_BEAK, [Math.cos(a0) * 0.018 * s, Math.sin(a0) * 0.018 * s, 0.3 * s], 0, BIRD_BEAK, [Math.cos(a1) * 0.018 * s, Math.sin(a1) * 0.018 * s, 0.3 * s], 0, BIRD_BEAK);
  }
  // Forked tail: two long feathers and a notch.
  tri([0, 0, -0.26 * s], 0, BIRD_BACK, [-0.1 * s, 0, -0.78 * s], 0, BIRD_BACK_LIGHT, [-0.02 * s, 0, -0.4 * s], 0, BIRD_BACK);
  tri([0, 0, -0.26 * s], 0, BIRD_BACK, [0.02 * s, 0, -0.4 * s], 0, BIRD_BACK, [0.1 * s, 0, -0.78 * s], 0, BIRD_BACK_LIGHT);
  tri([-0.02 * s, 0, -0.4 * s], 0, BIRD_BACK, [-0.1 * s, 0, -0.78 * s], 0, BIRD_BACK_LIGHT, [0.0, 0, -0.34 * s], 0, BIRD_BACK);
  tri([0.02 * s, 0, -0.4 * s], 0, BIRD_BACK, [0.0, 0, -0.34 * s], 0, BIRD_BACK, [0.1 * s, 0, -0.78 * s], 0, BIRD_BACK_LIGHT);
  // Wings, each of two parts (arm, hand) and five primary feathers splayed from the wrist.
  for (const side of [-1, 1]) {
    const P = (x: number, z: number): number[] => [side * x * s, 0, z * s];
    const shoulderF = P(0.07, 0.12), shoulderB = P(0.07, -0.16);
    const elbowF = P(0.42, 0.14), elbowB = P(0.42, -0.2);
    const wristF = P(0.68, 0.08), wristB = P(0.68, -0.24);
    tri(shoulderF, 0, BIRD_BACK, elbowF, 0.45, BIRD_BACK_LIGHT, shoulderB, 0, BIRD_BACK);
    tri(shoulderB, 0, BIRD_BACK, elbowF, 0.45, BIRD_BACK_LIGHT, elbowB, 0.45, BIRD_BACK);
    tri(elbowF, 0.45, BIRD_BACK_LIGHT, wristF, 0.75, BIRD_BACK, elbowB, 0.45, BIRD_BACK);
    tri(elbowB, 0.45, BIRD_BACK, wristF, 0.75, BIRD_BACK, wristB, 0.75, BIRD_BACK);
    const tips: Array<[number, number]> = [[0.98, -0.04], [1.03, -0.14], [1.02, -0.24], [0.96, -0.34], [0.86, -0.42]];
    tips.forEach(([x, z], k) => {
      const f = k / (tips.length - 1);
      const baseF = P(0.68, 0.08 - 0.32 * f);
      const baseB = P(0.68, 0.08 - 0.32 * Math.min(1, f + 0.28));
      tri(baseF, 0.75, BIRD_BACK, P(x, z), 1, BIRD_TIP, baseB, 0.75, BIRD_BACK);
    });
  }
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.setAttribute('aWing', new Float32BufferAttribute(w, 1));
  g.setAttribute('color', new Float32BufferAttribute(c, 3));
  return g;
}

export class WeatherView implements WorldView {
  readonly object = new Group();
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly unsubscribe: () => void;
  private readonly reduced: boolean;
  private readonly dark: boolean;
  private readonly horizon: Color;
  private readonly zenith: Color;
  private readonly sun: Sprite;
  /** The sharp disc of the sun (or the moon) inside its soft glow. */
  private readonly core: Sprite;
  private readonly clouds: InstancedMesh;
  private readonly cloudBase: Array<{ az: number; el: number; speed: number; w: number; h: number }> = [];
  private readonly rain: LineSegments;
  private readonly overcast: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly bolt: LineSegments;
  private readonly boltGlow: Sprite;
  private readonly photo: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly luminance: number;
  private readonly polished: boolean;
  private readonly birds: InstancedMesh;
  private readonly birdBase: Array<{ radius: number; height: number; phase: number; speed: number }> = [];
  private lastStrike = -1;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly pos = new Vector3();
  private readonly sc = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private readonly tmp = new Color();
  private readonly sunColor = new Color();

  constructor(private readonly plan: SpawnPlan) {
    this.object.name = 'weather';
    this.reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const colors = environmentColors(plan.template.palette);
    this.horizon = colors.horizon;
    this.zenith = colors.zenith;
    const bg = new Color(plan.template.palette.background);
    this.luminance = 0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b;
    this.dark = this.luminance < 0.05;
    // Towns and cities stand under the photographic sky too, not a flat palette gradient; the default plate world keeps
    // its night gradient (`#07051a`, reference image) even though it has a city.
    this.polished = plan.template.fx.material === 'polished' || (templateHasCity(plan.template) && !templateKeepsPlate(plan.template));
    const rng = mulberry32(hashSeed(plan.seed, 'weather'));
    const puff = radialAlphaTexture(64);
    this.disposables.push(puff);

    // Sun (or moon): one additive sprite with a soft glow.
    const sunMaterial = new SpriteMaterial({
      color: this.dark ? '#cfe3ff' : '#fff2c4',
      alphaMap: puff,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.sun = new Sprite(sunMaterial);
    this.sun.scale.setScalar(R * (this.dark ? 0.12 : 0.28));
    this.sun.renderOrder = -8;
    this.disposables.push(sunMaterial);
    const disk = diskAlphaTexture(64);
    const coreMaterial = new SpriteMaterial({ color: '#ffffff', alphaMap: disk, transparent: true, depthWrite: false, fog: false });
    this.core = new Sprite(coreMaterial);
    this.core.renderOrder = -7;
    this.disposables.push(disk, coreMaterial);

    // Overcast / lightning dome: darkens the sky with the cloud cover, whitens it on a flash.
    this.overcast = new Mesh(
      new SphereGeometry(R * 0.985, 24, 12),
      new MeshBasicMaterial({ color: '#232830', transparent: true, opacity: 0, side: BackSide, depthWrite: false, fog: false }),
    );
    this.overcast.renderOrder = -9;
    this.overcast.frustumCulled = false;
    this.disposables.push(this.overcast.geometry, this.overcast.material);

    // Photographic sky: two equirectangular photos crossfaded by the weather and the time of day.
    const placeholder = new Texture();
    this.photo = new Mesh(
      new SphereGeometry(R * 0.99, 48, 24),
      new ShaderMaterial({
        vertexShader: PHOTO_VERTEX,
        fragmentShader: PHOTO_FRAGMENT,
        uniforms: { uA: { value: placeholder }, uB: { value: placeholder }, uMix: { value: 0 }, uFlash: { value: 0 }, uHaze: { value: this.horizon.clone() } },
        side: BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.photo.renderOrder = -9;
    this.photo.frustumCulled = false;
    this.photo.visible = false;
    this.disposables.push(this.photo.geometry, this.photo.material, placeholder);

    // Clouds: soft puffs on the dome, facing the viewer, drifting around it at their own slow speed.
    const puffGeometry = new PlaneGeometry(1, 1);
    const cloudMaterial = new MeshBasicMaterial({
      color: '#ffffff',
      alphaMap: puff,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      fog: false,
      side: DoubleSide,
    });
    this.clouds = new InstancedMesh(puffGeometry, cloudMaterial, WEATHER_BUDGET.clouds);
    this.clouds.count = 0;
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = -7;
    this.disposables.push(puffGeometry, cloudMaterial);
    // Clouds come in banks of three puffs sharing a place on the dome, low enough to sit above the horizon.
    for (let i = 0; i < WEATHER_BUDGET.clouds; i += 3) {
      const az = rng() * Math.PI * 2;
      const el = 0.03 + 0.34 * rng();
      const speed = 0.002 + 0.004 * rng();
      const w = R * (0.13 + 0.15 * rng());
      for (let k = 0; k < 3; k += 1) {
        const pw = w * (0.7 + 0.5 * rng());
        this.cloudBase.push({ az: az + (rng() - 0.5) * 0.16, el: el + (rng() - 0.5) * 0.05, speed, w: pw, h: pw * (0.4 + 0.15 * rng()) });
      }
    }

    // Rain: vertical streaks in a cylinder around the plate, wrapped and slanted in the vertex shader.
    const drops = WEATHER_BUDGET.raindrops;
    const positions = new Float32Array(drops * 2 * 3);
    const ends = new Float32Array(drops * 2);
    const speeds = new Float32Array(drops * 2);
    for (let i = 0; i < drops; i += 1) {
      const a = rng() * Math.PI * 2;
      const r = RAIN_RADIUS_M * Math.sqrt(rng());
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = rng() * RAIN_HEIGHT_M;
      const speed = RAIN_SPEED * (0.8 + 0.4 * rng());
      for (let e = 0; e < 2; e += 1) {
        positions.set([x, y, z], (i * 2 + e) * 3);
        ends[i * 2 + e] = e;
        speeds[i * 2 + e] = speed;
      }
    }
    const rainGeometry = new BufferGeometry();
    rainGeometry.setAttribute('position', new BufferAttribute(positions, 3));
    rainGeometry.setAttribute('aEnd', new BufferAttribute(ends, 1));
    rainGeometry.setAttribute('aSpeed', new BufferAttribute(speeds, 1));
    const rainMaterial = new ShaderMaterial({
      vertexShader: RAIN_VERTEX,
      fragmentShader: RAIN_FRAGMENT,
      uniforms: { uTime: { value: 0 }, uSlant: { value: 0 }, uHeight: { value: RAIN_HEIGHT_M }, uColor: { value: new Color('#bcd2ff') }, uOpacity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.rain = new LineSegments(rainGeometry, rainMaterial);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.rain.renderOrder = 5;
    this.disposables.push(rainGeometry, rainMaterial);

    // Lightning bolt: a jagged line, re-drawn (seeded) when a new strike starts.
    const boltGeometry = new BufferGeometry();
    boltGeometry.setAttribute('position', new BufferAttribute(new Float32Array(BOLT_SEGMENTS * 2 * 3), 3));
    const boltMaterial = new LineBasicMaterial({ color: '#efe6ff', transparent: true, opacity: 0, fog: false, depthWrite: false, blending: AdditiveBlending });
    this.bolt = new LineSegments(boltGeometry, boltMaterial);
    const glowMaterial = new SpriteMaterial({ color: '#b9a8ff', alphaMap: puff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false });
    this.boltGlow = new Sprite(glowMaterial);
    this.boltGlow.visible = false;
    this.disposables.push(glowMaterial);
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    this.disposables.push(boltGeometry, boltMaterial);

    // Birds: one flat V each, flapping in the vertex shader, flying circles around the plate.
    const birdMaterial = new ShaderMaterial({
      vertexShader: BIRD_VERTEX,
      fragmentShader: BIRD_FRAGMENT,
      uniforms: { uTime: { value: 0 }, uFlap: { value: this.reduced ? 0 : 1 }, uColor: { value: new Color(this.dark ? '#8d98b8' : '#ffffff') } },
      side: DoubleSide,
      fog: false,
    });
    const birdGeo = birdGeometry();
    this.birds = new InstancedMesh(birdGeo, birdMaterial, WEATHER_BUDGET.birds);
    this.birds.count = 0;
    this.birds.frustumCulled = false;
    this.disposables.push(birdGeo, birdMaterial);
    for (let i = 0; i < WEATHER_BUDGET.birds; i += 1) {
      this.birdBase.push({ radius: 16 + 34 * rng(), height: 10 + 18 * rng(), phase: rng() * Math.PI * 2, speed: (0.12 + 0.1 * rng()) * (rng() < 0.5 ? 1 : -1) });
    }

    this.object.visible = plan.template.fx.environment !== 'underwater'; // no sky, sun, clouds or rain under the sea
    this.object.add(this.photo, this.overcast, this.sun, this.core, this.clouds, this.rain, this.bolt, this.boltGlow, this.birds);
    this.applyScale(scaleStore.mode);
    const offScale = scaleStore.subscribe((mode) => this.applyScale(mode));
    this.unsubscribe = offScale;
  }

  private applyScale(mode: ScaleMode): void {
    this.object.scale.setScalar(environmentScale(mode));
  }

  update(state: WorldState): void {
    if (!this.object.visible) return;
    const settings = weatherStore.settings;
    const w = weatherAt(this.plan, state.t, settings.mode);
    const t = state.t;
    const photo = this.updatePhoto(w, settings.realSky && this.polished, resolveTime(settings.time, this.luminance));
    this.updateSky(w, t);
    this.updateClouds(w, t);
    // A real sky already has its sun, clouds and overcast: the drawn ones only stay as the fallback.
    if (photo) {
      this.sun.visible = false;
      this.core.visible = false;
      this.clouds.visible = false;
      this.overcast.visible = false;
    }
    this.updateRain(w, t);
    this.updateBolt(w);
    this.updateBirds(w, t);
  }

  /** Shows the photographic sky and returns true when it is drawn (its photos are loaded). */
  private updatePhoto(w: Weather, enabled: boolean, time: 'day' | 'sunset' | 'night'): boolean {
    if (!enabled) {
      this.photo.visible = false;
      return false;
    }
    const weights = skyWeights(w, time);
    for (const id of SKY_IDS) if (weights[id] > 0.001) skyTexture(id); // start loading what the weather is heading to
    const ranked = [...SKY_IDS].sort((a, b) => weights[b] - weights[a]);
    const [first, second] = [ranked[0]!, ranked[1]!];
    const a = skyTexture(first);
    const b = skyTexture(second);
    if (!skyLoaded(first) || !skyLoaded(second)) {
      this.photo.visible = false;
      return false;
    }
    const total = weights[first] + weights[second];
    const u = this.photo.material.uniforms;
    u.uA!.value = a;
    u.uB!.value = b;
    u.uMix!.value = total > 0 ? weights[second] / total : 0;
    u.uFlash!.value = this.reduced ? 0 : w.flash * 0.6;
    this.photo.visible = true;
    return true;
  }

  private updateSky(w: Weather, t: number): void {
    // The body crawls across the sky over the song (about 70 degrees of azimuth, a slow rise and fall), so it never
    // races: the time of day decides where it starts. Day: a bright sun; sunset: a big orange sun sinking toward the
    // horizon; night: a small cool moon. Behind the clouds it fades.
    const progress = this.plan.durationSec > 0 ? Math.min(1, Math.max(0, t / this.plan.durationSec)) : 0.5;
    const time = resolveTime(weatherStore.settings.time, this.luminance);
    const deg = Math.PI / 180;
    let az = (-35 + 70 * progress) * deg;
    let el: number;
    let size: number;
    if (time === 'sunset') {
      el = (13 - 9 * progress) * deg;
      size = 0.34;
      this.sunColor.set('#ff9a4a');
    } else if (time === 'night') {
      az = (-25 + 40 * progress) * deg;
      el = (42 + 8 * Math.sin(Math.PI * progress)) * deg;
      size = 0.1;
      this.sunColor.set('#cfe3ff');
    } else {
      el = (16 + 32 * Math.sin(Math.PI * progress)) * deg;
      size = 0.24;
      this.sunColor.set('#fff2c4').lerp(this.tmp.set('#ffd08a'), Math.max(0, 1 - el / (30 * deg)) * 0.7); // warmer when low
    }
    this.sun.position.set(Math.sin(az) * Math.cos(el) * R * 0.85, Math.sin(el) * R * 0.85, -Math.cos(az) * Math.cos(el) * R * 0.85);
    this.sun.scale.setScalar(R * size);
    const sunMaterial = this.sun.material as SpriteMaterial;
    sunMaterial.color.copy(this.sunColor);
    sunMaterial.opacity = (time === 'night' ? 0.6 : 0.95) * w.sun;
    this.sun.visible = w.sun > 0.01;
    this.core.position.copy(this.sun.position);
    this.core.scale.setScalar(R * size * (time === 'night' ? 0.34 : 0.16));
    const coreMaterial = this.core.material as SpriteMaterial;
    coreMaterial.color.copy(this.sunColor).lerp(this.tmp.set('#ffffff'), time === 'night' ? 0.4 : 0.65);
    coreMaterial.opacity = Math.min(1, w.sun * 1.2);
    this.core.visible = this.sun.visible;
    const flash = this.reduced ? 0 : w.flash;
    this.lightGlass(w, time, flash);
    const mat = this.overcast.material;
    mat.color.set('#232830').lerp(this.tmp.set('#dfe8ff'), Math.min(1, flash * 1.4));
    mat.opacity = Math.max(w.cloudCover * (0.18 + 0.4 * w.storm), flash * 0.7);
    this.overcast.visible = mat.opacity > 0.004;
  }

  /**
   * Gives the glass of the buildings what it should mirror: the sun (or moon) where it hangs, the colour of the sky from
   * its zenith to a glowing horizon (warm at sunset and in a lit city at night), less sun behind clouds, wet facades in
   * the rain, a white flash in a storm. Shared state read by the authored building material; nothing is stored.
   */
  private lightGlass(w: Weather, time: 'day' | 'sunset' | 'night', flash: number): void {
    const g = GLASS_LIGHT;
    g.sunDir.copy(this.sun.position).normalize();
    g.sunColor.copy(this.sunColor);
    const clear = 1 - Math.min(1, w.cloudCover * 0.85);
    g.sun.value = (time === 'night' ? 0.22 : time === 'sunset' ? 0.85 : 1) * Math.max(w.sun, 0) * clear;
    g.wet.value = Math.min(1, w.rain * 0.9 + w.storm * 0.3);
    g.night.value = Math.max(0, (time === 'night' ? 0.96 : time === 'sunset' ? 0.55 : 0.04) - flash * 0.5);
    if (time === 'day') {
      g.horizon.set('#cfe0f2');
      g.zenith.set('#3d73b8');
    } else if (time === 'sunset') {
      g.horizon.set('#ff8f4d');
      g.zenith.set('#2c3a78').lerp(this.zenith, 0.35);
    } else {
      g.horizon.copy(this.horizon).lerp(this.tmp.set('#ff9a5a'), 0.4); // the glow of the lit city on the low sky
      g.zenith.copy(this.zenith).lerp(this.tmp.set('#0a1230'), 0.4);
    }
    const grey = Math.min(1, w.cloudCover * 0.8);
    if (grey > 0) {
      g.horizon.lerp(this.tmp.set('#8b95a3'), grey * (time === 'night' ? 0.25 : 0.7));
      g.zenith.lerp(this.tmp.set('#4a525e'), grey * (time === 'night' ? 0.2 : 0.7));
    }
    if (flash > 0) g.horizon.lerp(this.tmp.set('#dfe8ff'), Math.min(1, flash));
  }

  private updateClouds(w: Weather, t: number): void {
    const n = Math.round(w.cloudCover * WEATHER_BUDGET.clouds);
    const drift = this.reduced ? 0 : t;
    for (let i = 0; i < n; i += 1) {
      const c = this.cloudBase[i]!;
      const az = c.az + c.speed * drift * (0.5 + w.wind);
      const r = R * 0.9;
      this.pos.set(Math.cos(az) * Math.cos(c.el) * r, Math.sin(c.el) * r * 0.75 + R * 0.03, Math.sin(az) * Math.cos(c.el) * r);
      // Face the viewer at the centre: a plane whose normal (+z) points at the origin.
      this.q.setFromUnitVectors(new Vector3(0, 0, 1), this.sc.copy(this.pos).negate().normalize());
      this.m.compose(this.pos, this.q, this.sc.set(c.w, c.h, 1));
      this.clouds.setMatrixAt(i, this.m);
    }
    this.clouds.count = n;
    this.clouds.instanceMatrix.needsUpdate = true;
    this.clouds.visible = n > 0;
    // White in fair weather, slate grey in storms; a night palette keeps them dim.
    const grey = Math.min(1, 0.25 * w.cloudCover + 0.6 * w.storm + 0.35 * w.rain);
    const base = this.dark ? 0.5 : 1.6;
    (this.clouds.material as MeshBasicMaterial).color.setScalar(base * (1 - 0.65 * grey)).lerp(this.horizon, this.dark ? 0.25 : 0.1);
  }

  private updateRain(w: Weather, t: number): void {
    const visible = w.rain > 0.02;
    this.rain.visible = visible;
    if (!visible) return;
    const material = this.rain.material as ShaderMaterial;
    material.uniforms.uTime!.value = this.reduced ? 0 : t;
    material.uniforms.uSlant!.value = 0.04 + 0.22 * w.wind * (0.4 + w.storm);
    material.uniforms.uOpacity!.value = 0.12 + 0.4 * w.rain;
    this.rain.geometry.setDrawRange(0, Math.max(2, Math.round(w.rain * WEATHER_BUDGET.raindrops)) * 2);
  }

  private updateBolt(w: Weather): void {
    const on = !this.reduced && w.flash > 0.25 && w.strike >= 0;
    this.bolt.visible = on;
    this.boltGlow.visible = on;
    if (!on) return;
    (this.bolt.material as LineBasicMaterial).opacity = Math.min(1, w.flash * 1.6);
    (this.boltGlow.material as SpriteMaterial).opacity = Math.min(0.9, w.flash * 1.1);
    if (w.strike === this.lastStrike) return;
    this.lastStrike = w.strike;
    const rng = mulberry32(hashSeed(this.plan.seed, `bolt:${w.strike}`));
    const az = rng() * Math.PI * 2;
    const dist = 38 + 24 * rng();
    const bx = Math.cos(az) * dist;
    const bz = Math.sin(az) * dist;
    const top = 38 + 8 * rng();
    const step = top / BOLT_TRUNK;
    const attr = this.bolt.geometry.getAttribute('position') as BufferAttribute;
    const trunk: Array<[number, number, number]> = [];
    let x = bx;
    let z = bz;
    for (let i = 0; i <= BOLT_TRUNK; i += 1) {
      trunk.push([x, top - i * step, z]);
      x += (rng() - 0.5) * 6;
      z += (rng() - 0.5) * 6;
    }
    let seg = 0;
    const put = (a: [number, number, number], b: [number, number, number]): void => {
      attr.setXYZ(seg * 2, ...a);
      attr.setXYZ(seg * 2 + 1, ...b);
      seg += 1;
    };
    for (let i = 0; i < BOLT_TRUNK; i += 1) put(trunk[i]!, trunk[i + 1]!);
    for (let f = 0; f < BOLT_FORKS; f += 1) {
      // A fork leaves the trunk in the upper two thirds and spreads sideways while it falls.
      const start = trunk[2 + Math.floor(rng() * (BOLT_TRUNK - 6))]!;
      const dir = rng() * Math.PI * 2;
      let p: [number, number, number] = [...start];
      for (let i = 0; i < BOLT_FORK_LEN; i += 1) {
        const q: [number, number, number] = [p[0] + Math.cos(dir) * (2 + 3 * rng()), p[1] - step * (0.6 + 0.5 * rng()), p[2] + Math.sin(dir) * (2 + 3 * rng())];
        put(p, q);
        p = q;
      }
    }
    attr.needsUpdate = true;
    this.boltGlow.position.set(bx, top * 0.55, bz);
    this.boltGlow.scale.setScalar(top * 0.9);
  }

  private updateBirds(w: Weather, t: number): void {
    const n = Math.round(w.birds * WEATHER_BUDGET.birds);
    const time = this.reduced ? 0 : t;
    for (let i = 0; i < n; i += 1) {
      const b = this.birdBase[i]!;
      const a = b.phase + b.speed * time;
      this.pos.set(Math.cos(a) * b.radius, b.height + Math.sin(a * 3 + b.phase) * 1.2, Math.sin(a) * b.radius);
      // Heading along the circle (the bird's nose is +z).
      this.q.setFromAxisAngle(this.up, -a + (b.speed > 0 ? Math.PI : 0));
      this.m.compose(this.pos, this.q, this.sc.set(1, 1, 1));
      this.birds.setMatrixAt(i, this.m);
    }
    this.birds.count = n;
    this.birds.instanceMatrix.needsUpdate = true;
    this.birds.visible = n > 0;
    (this.birds.material as ShaderMaterial).uniforms.uTime!.value = time;
  }

  dispose(): void {
    this.unsubscribe();
    for (const d of this.disposables) d.dispose();
    this.clouds.dispose();
    this.birds.dispose();
    this.object.removeFromParent();
  }
}
