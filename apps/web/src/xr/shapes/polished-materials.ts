/**
 * Polished materials (I19): lit PBR (`MeshStandardMaterial`) with sky reflections, for the object kinds, crystals,
 * clusters and recipes of a template whose `fx.material` is `polished`. Buildings (window shader), spikes (additive glow),
 * terrain, staff and glyphs keep their unlit neon materials. Vertex colors carry the baked color and occlusion, the
 * instance color tints them, the scene's ambient and sun lights shade them, and the night-sky HDRI (`public/env`, CC0,
 * see `public/env/LICENSE.md`) gives the reflections. One material per kind, shared by one InstancedMesh.
 */
import {
  EquirectangularReflectionMapping,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  type Texture,
} from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { FOLIAGE_SWAY, FOLIAGE_SWAY_SPEED } from './city-materials';

export interface Surface {
  readonly roughness: number;
  readonly metalness: number;
  /** Strength of the sky reflection. */
  readonly reflection: number;
}

/** Surface of each kind. Metal and glossy kinds reflect the sky; plants and clouds stay matte. */
export const SURFACES: Readonly<Record<string, Surface>> = {
  cloud: { roughness: 1, metalness: 0, reflection: 0.15 },
  tree: { roughness: 0.78, metalness: 0, reflection: 0.35 },
  conifer: { roughness: 0.78, metalness: 0, reflection: 0.35 },
  bush: { roughness: 0.82, metalness: 0, reflection: 0.3 },
  car: { roughness: 0.28, metalness: 0.65, reflection: 1.4 },
  bicycle: { roughness: 0.3, metalness: 0.7, reflection: 1.2 },
  airplane: { roughness: 0.25, metalness: 0.7, reflection: 1.4 },
  crystal: { roughness: 0.06, metalness: 0.15, reflection: 1.8 },
  cluster: { roughness: 0.3, metalness: 0.25, reflection: 1.1 },
};
/** Recipes (`recipe:<name>`) and anything else not listed. */
export const DEFAULT_SURFACE: Surface = { roughness: 0.45, metalness: 0.2, reflection: 0.9 };
export const POLISHED_KINDS: ReadonlySet<string> = new Set(Object.keys(SURFACES));

export function isPolishedKind(kind: string): boolean {
  return POLISHED_KINDS.has(kind) || kind.startsWith('recipe:');
}

export function surfaceOf(kind: string): Surface {
  return SURFACES[kind] ?? DEFAULT_SURFACE;
}

/** Detail texture set of a kind (`public/textures/<set>-{detail,normal,rough}.jpg`, CC0 ambientCG), when it has one. */
export const TEXTURE_SET: Readonly<Record<string, string>> = {
  tree: 'bark',
  conifer: 'bark',
  bush: 'foliage',
  car: 'paint',
  bicycle: 'paint',
  airplane: 'metal',
  cluster: 'rock',
};
const NORMAL_SCALE = 0.8;

export interface DetailMaps {
  readonly detail: Texture;
  readonly normal: Texture;
  readonly rough: Texture;
}

const detailCache = new Map<string, Promise<DetailMaps | null>>();

function loadTexture(loader: TextureLoader, url: string, srgb: boolean): Promise<Texture> {
  return loader.loadAsync(url).then((texture) => {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    texture.anisotropy = 4;
    return texture;
  });
}

/** The three maps of a set, loaded once and shared; `null` when they cannot be loaded (the material stays untextured). */
export function loadDetailMaps(set: string, base = '/textures'): Promise<DetailMaps | null> {
  let promise = detailCache.get(set);
  if (!promise) {
    const loader = new TextureLoader();
    promise = Promise.all([
      loadTexture(loader, `${base}/${set}-detail.jpg`, true),
      loadTexture(loader, `${base}/${set}-normal.jpg`, false),
      loadTexture(loader, `${base}/${set}-rough.jpg`, false),
    ])
      .then(([detail, normal, rough]) => ({ detail, normal, rough }))
      .catch(() => null);
    detailCache.set(set, promise);
  }
  return promise;
}

/** Gives a polished material its detail maps once they have loaded. */
export function applyDetailMaps(material: MeshStandardMaterial, maps: DetailMaps): void {
  material.map = maps.detail;
  material.normalMap = maps.normal;
  material.normalScale = new Vector2(NORMAL_SCALE, NORMAL_SCALE);
  material.roughnessMap = maps.rough;
  material.needsUpdate = true;
}

let skyPromise: Promise<Texture | null> | null = null;

/** The sky used for reflections, loaded once; `null` when it cannot be loaded (materials still work without it). */
export function loadSkyEnvironment(url = '/env/night-sky-1k.hdr'): Promise<Texture | null> {
  skyPromise ??= new HDRLoader()
    .loadAsync(url)
    .then((texture) => {
      texture.mapping = EquirectangularReflectionMapping;
      return texture;
    })
    .catch(() => null);
  return skyPromise;
}

/** Foliage sway on a lit material: same shader hook as `foliageMaterial`, `userData.mwTime` set from the audio clock. */
function addSway(material: MeshStandardMaterial): void {
  const time = { value: 0 };
  material.userData.mwTime = time;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.mwTime = time;
    shader.vertexShader =
      'uniform float mwTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef USE_INSTANCING
  float mwPhase = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 2.3;
#else
  float mwPhase = 0.0;
#endif
  transformed.x += sin(mwTime * ${FOLIAGE_SWAY_SPEED.toFixed(2)} + mwPhase) * position.y * position.y * ${FOLIAGE_SWAY.toFixed(3)};`,
      );
  };
  material.customProgramCacheKey = () => 'mw-polished-sway-v1';
}


/**
 * Body motion of ocean life (I37), in the vertex shader so it costs nothing per frame on the CPU and stays on the audio
 * clock (`userData.mwTime`; frozen while paused). Models are fitted nose toward +x, length 1, so `0.5 - position.x`
 * is how far behind the head a vertex is. `userData.mwHeight` is the fitted model height (set once it has loaded).
 *   tail    side-to-side beat that grows toward the tail (fish, shark)
 *   fluke   up-and-down beat of the tail (whale, dolphin)
 *   wing    the wings of a manta flap, more toward the tips
 *   pulse   the bell of a jellyfish contracts and relaxes, the tentacles trail
 *   plant   the plant leans and sways with the current, more toward the top
 *   spin    the sails of a windmill turn round the hub on the front of the tower
 */
export type SwimMode = 'tail' | 'fluke' | 'wing' | 'pulse' | 'plant' | 'spin';

export const SWIM_MODES: Readonly<Record<string, { mode: SwimMode; speed: number; amount: number }>> = {
  'recipe:shark': { mode: 'tail', speed: 3.4, amount: 0.07 },
  'recipe:clownfish': { mode: 'tail', speed: 9, amount: 0.09 },
  'recipe:pufferfish': { mode: 'tail', speed: 7, amount: 0.08 },
  'recipe:fish_school': { mode: 'tail', speed: 8, amount: 0.05 },
  'recipe:sea_turtle': { mode: 'tail', speed: 2.4, amount: 0.03 },
  'recipe:whale': { mode: 'fluke', speed: 1.2, amount: 0.05 },
  'recipe:dolphin': { mode: 'fluke', speed: 4.2, amount: 0.07 },
  'recipe:manta_ray': { mode: 'wing', speed: 2.2, amount: 0.12 },
  'recipe:dragon': { mode: 'wing', speed: 3.2, amount: 0.1 },
  'recipe:jellyfish': { mode: 'pulse', speed: 2.6, amount: 1 },
  'recipe:village_windmill': { mode: 'spin', speed: 0.9, amount: 1 },
  'recipe:kelp': { mode: 'plant', speed: 1.1, amount: 0.3 },
  'recipe:seagrass': { mode: 'plant', speed: 1.5, amount: 0.3 },
  'recipe:sea_anemone': { mode: 'plant', speed: 1.8, amount: 0.07 },
  'recipe:coral_fan': { mode: 'plant', speed: 0.9, amount: 0.05 },
};

const SWIM_BODY: Readonly<Record<SwimMode, string>> = {
  spin: `float hubY = mwHeight * 0.608;
  float sail = step(0.24, position.x) * step(0.2, position.y / max(mwHeight, 0.001));
  float dy = (position.y - hubY) / max(mwAspect, 0.001);
  float ang = (mwTime * mwSpeed + mwPhase) * sail;
  transformed.y = hubY + (dy * cos(ang) - position.z * sin(ang)) * mwAspect;
  transformed.z = dy * sin(ang) + position.z * cos(ang);`,
  tail: `float w = pow(clamp(0.5 - position.x, 0.0, 1.0), 1.5);
  transformed.z += sin(mwTime * mwSpeed - position.x * 5.0 + mwPhase) * mwAmount * w;`,
  fluke: `float w = pow(clamp(0.5 - position.x, 0.0, 1.0), 1.5);
  transformed.y += sin(mwTime * mwSpeed - position.x * 5.0 + mwPhase) * mwAmount * w;`,
  wing: `float a = abs(position.z);
  transformed.y += sin(mwTime * mwSpeed + mwPhase - a * 4.0) * mwAmount * smoothstep(0.06, 0.5, a);`,
  pulse: `float hn = clamp(position.y / max(mwHeight, 0.001), 0.0, 1.0);
  float bell = smoothstep(0.45, 0.8, hn);
  float k = sin(mwTime * mwSpeed + mwPhase);
  transformed.xz *= 1.0 + 0.12 * mwAmount * k * bell;
  transformed.y -= 0.06 * mwAmount * mwHeight * k * bell;
  transformed.x += sin(mwTime * mwSpeed * 0.7 - hn * 4.0 + mwPhase) * 0.03 * (1.0 - bell);`,
  plant: `float hn = clamp(position.y / max(mwHeight, 0.001), 0.0, 1.0);
  transformed.x += sin(mwTime * mwSpeed + mwPhase + hn * 2.2) * mwAmount * hn * hn;
  transformed.z += cos(mwTime * mwSpeed * 0.8 + mwPhase) * mwAmount * 0.5 * hn * hn;`,
};

function addSwim(material: MeshStandardMaterial, mode: SwimMode, speed: number, amount: number): void {
  const time = { value: 0 };
  const height = { value: 1 };
  const aspect = { value: 1 };
  material.userData.mwAspect = aspect;
  material.userData.mwTime = time;
  material.userData.mwHeight = height;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.mwTime = time;
    shader.uniforms.mwHeight = height;
    shader.uniforms.mwAspect = aspect;
    shader.vertexShader =
      'uniform float mwTime;\nuniform float mwHeight;\nuniform float mwAspect;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  float mwSpeed = ${speed.toFixed(2)};
  float mwAmount = ${amount.toFixed(3)};
#ifdef USE_INSTANCING
  float mwPhase = float(gl_InstanceID) * 1.7; // a phase per instance: it must not depend on the position, animals move
#else
  float mwPhase = 0.0;
#endif
  ${SWIM_BODY[mode]}`,
      );
  };
  material.customProgramCacheKey = () => `mw-swim-${mode}-${speed}-${amount}`;
}

/**
 * City adverts (`scripts/blender/build_ads.py`). Two vertex colours of their models are a contract with this shader:
 *   pure green (`#00ff00`) is a screen: it plays an advert, a new slide every few seconds (two-colour background, a logo
 *     disc, a band of scrolling text, a wipe between slides), lit by itself, day and night;
 *   pure blue (`#0000ff`) is a hologram: it turns round the vertical axis of the model and bobs, drawn as glowing cyan
 *     scan lines (the gaps are discarded up close; far away it is solid, so nothing shimmers).
 * The colours are tested by ratio, since the baked ambient occlusion darkens them. Time is the audio clock (`mwTime`).
 */
export const AD_KINDS: ReadonlySet<string> = new Set(['recipe:led_screen', 'recipe:hologram', 'recipe:ad_column']);

const AD_HASH = `float mwAdHash(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
vec3 mwAdHue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }`;

function addAdLights(material: MeshStandardMaterial): void {
  const time = { value: 0 };
  const height = { value: 1 };
  material.userData.mwTime = time;
  material.userData.mwHeight = height;
  material.userData.mwAspect = { value: 1 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.mwTime = time;
    shader.uniforms.mwHeight = height;
    const varyings = 'varying float vMwScreen;\nvarying float vMwHolo;\nvarying vec3 vMwLocal;\nflat varying float vMwSeed;\n';
    shader.vertexShader =
      'uniform float mwTime;\nuniform float mwHeight;\n' +
      varyings +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vMwScreen = 0.0;
  vMwHolo = 0.0;
#ifdef USE_COLOR
  vMwScreen = step(0.15, color.g) * step(color.r, 0.2 * color.g) * step(color.b, 0.2 * color.g);
  vMwHolo = step(0.15, color.b) * step(color.r, 0.2 * color.b) * step(color.g, 0.2 * color.b);
#endif
#ifdef USE_INSTANCING
  vMwSeed = mod(float(gl_InstanceID) * 7.0, 97.0);
#else
  vMwSeed = 0.0;
#endif
  vMwLocal = position;
  if (vMwHolo > 0.5) {
    float a = mwTime * 0.9 + vMwSeed;
    transformed.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * transformed.xz;
    transformed.y += sin(mwTime * 1.7 + vMwSeed) * 0.025 * mwHeight;
  }`,
      );
    shader.fragmentShader =
      'uniform float mwTime;\nuniform float mwHeight;\n' +
      varyings +
      AD_HASH +
      '\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  if (vMwScreen > 0.5) {
    vec2 q = vec2(vMwLocal.x + vMwLocal.z, vMwLocal.y / max(mwHeight, 0.001)); // across the face (or round a column), up
    float clock = mwTime / 5.0 + vMwSeed * 0.37;
    float slide = floor(clock);
    float k = fract(clock);
    float h = mwAdHash(slide * 7.13 + vMwSeed);
    vec3 col = mix(mwAdHue(h), mwAdHue(fract(h + 0.38)) * 0.55, smoothstep(-0.6, 0.6, q.x * 1.6 + (q.y - 0.7) * 2.4 + sin(mwTime * 0.6) * 0.2));
    vec2 c = vec2(mix(-0.3, 0.3, mwAdHash(slide * 3.1 + vMwSeed)), 0.0);
    float d = length(vec2((q.x - c.x) * 2.0, fract(q.y * 2.2 + h) - 0.5));
    float fw = max(fwidth(d), 1e-4);
    col = mix(col, vec3(1.0, 0.97, 0.9), (1.0 - smoothstep(0.32 - fw, 0.32 + fw, d)) * 0.85); // logo disc
    float band = fract(q.y * 6.0 + h * 3.0);
    float letters = step(0.35, mwAdHash(floor((q.x + mwTime * 0.12) * 24.0) + slide * 13.0));
    float far = smoothstep(0.15, 0.5, fwidth(q.x * 24.0));
    float text = smoothstep(0.42, 0.46, band) * (1.0 - smoothstep(0.58, 0.62, band)) * mix(letters, 0.5, far);
    col = mix(col, vec3(1.0), text * 0.8);
    float wipe = smoothstep(0.0, 0.05, k) * (1.0 - smoothstep(0.96, 1.0, k));
    col *= 0.15 + 0.85 * wipe;
    float grid = mix(0.82 + 0.18 * step(0.25, fract(q.x * 220.0)) * step(0.25, fract(q.y * 120.0)), 0.9, smoothstep(0.2, 0.6, fwidth(q.x * 220.0))); // LED pixels, faded far away
    diffuseColor.rgb = col * 0.05;
    totalEmissiveRadiance = col * grid * 0.95;
  }
  if (vMwHolo > 0.5) {
    float y = vMwLocal.y * 160.0 - mwTime * 2.0;
    float near = 1.0 - smoothstep(0.3, 0.7, fwidth(y));
    if (near > 0.5 && fract(y) < 0.45) discard;
    float flicker = 0.88 + 0.12 * sin(mwTime * 31.0 + vMwSeed) * sin(mwTime * 7.0);
    diffuseColor.rgb = vec3(0.0);
    totalEmissiveRadiance = vec3(0.35, 0.92, 1.0) * flicker * (0.85 - 0.25 * near);
  }`,
      );
  };
  material.customProgramCacheKey = () => 'mw-ad-v1';
}

/**
 * Car paint and parts (`scripts/blender/build_cars.py`). The vertex colour says what a surface is:
 *   magenta (`#ff00ff`) body paint: takes the instance colour (a real car colour, `CAR_PAINTS`), glossy with a metallic flake;
 *   dark blue-black glass: near-mirror, dark;  near-black neutral rubber and plastic: matte;
 *   light cool grey alloy and chrome: metal;  pure yellow headlamps and pure red tail lamps: they glow.
 * Everything but the paint keeps its own colour (the instance colour does not tint glass or tyres).
 */
export const CAR_SHADED: ReadonlySet<string> = new Set(['car']);

function addCarShading(material: MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    const varyings = 'varying vec4 vMwPart;\nvarying float vMwLamp;\n';
    shader.vertexShader =
      varyings +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
  vMwPart = vec4(0.0);
  vMwLamp = 0.0;
#ifdef USE_COLOR
  {
    vec3 c = color.rgb;
    float mx = max(c.r, max(c.g, c.b));
    float mn = min(c.r, min(c.g, c.b));
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float paint = step(0.12, mx) * step(c.g, 0.2 * min(c.r, c.b)) * step(abs(c.r - c.b), 0.25 * mx);
    float glass = (1.0 - paint) * step(lum, 0.2) * step(1.3 * c.r + 0.01, c.b);
    float neutral = step(mx - mn, 0.08 * mx + 0.01);
    float rubber = (1.0 - paint) * (1.0 - glass) * neutral * step(lum, 0.13);
    float metal = (1.0 - paint) * neutral * step(0.5, lum) * step(c.r, c.b + 0.02);
    float head = step(0.3, c.r) * step(0.3, c.g) * step(c.b, 0.15 * min(c.r, c.g));
    float tail = step(0.25, c.r) * step(c.g, 0.12 * c.r) * step(c.b, 0.12 * c.r);
    vMwPart = vec4(paint, glass, rubber, metal);
    vMwLamp = head + 2.0 * tail;
  #ifdef USE_INSTANCING_COLOR
    vColor.rgb = mix(c, instanceColor.rgb * mx, paint); // paint takes the car's colour, the rest keeps its own
  #endif
  }
#endif`,
      );
    shader.fragmentShader =
      varyings +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.2, vMwPart.x);
  roughnessFactor = mix(roughnessFactor, 0.03, vMwPart.y);
  roughnessFactor = mix(roughnessFactor, 0.85, vMwPart.z);
  roughnessFactor = mix(roughnessFactor, 0.14, vMwPart.w);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
  metalnessFactor = mix(metalnessFactor, 0.35, vMwPart.x);
  metalnessFactor = mix(metalnessFactor, 0.9, vMwPart.y);
  metalnessFactor = mix(metalnessFactor, 0.0, vMwPart.z);
  metalnessFactor = mix(metalnessFactor, 1.0, vMwPart.w);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
  if (vMwLamp > 0.5) totalEmissiveRadiance += vMwLamp > 1.5 ? vec3(0.75, 0.04, 0.03) : vec3(1.0, 0.94, 0.8);`,
        );
  };
  material.customProgramCacheKey = () => 'mw-car-v1';
}

const SWAYING: ReadonlySet<string> = new Set(['tree', 'conifer', 'bush']);

/** Lit PBR material of a kind. `sky` (optional) is the reflection environment, `reflectionScale` follows the palette. */
export function polishedMaterial(
  kind: string,
  vertexColors: boolean,
  sky: Texture | null = null,
  reflectionScale = 1,
  roughness?: number,
): MeshStandardMaterial {
  const surface = surfaceOf(kind);
  const material = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors,
    roughness: roughness ?? surface.roughness,
    metalness: surface.metalness,
    envMap: sky,
    envMapIntensity: surface.reflection * reflectionScale,
  });
  if (SWAYING.has(kind)) addSway(material);
  const swim = SWIM_MODES[kind];
  if (swim) addSwim(material, swim.mode, swim.speed, swim.amount);
  if (AD_KINDS.has(kind)) addAdLights(material);
  if (CAR_SHADED.has(kind)) addCarShading(material);
  return material;
}

/** Gives a polished material its sky once it has loaded. */
export function applySky(material: MeshStandardMaterial, sky: Texture): void {
  material.envMap = sky;
  material.needsUpdate = true;
}
