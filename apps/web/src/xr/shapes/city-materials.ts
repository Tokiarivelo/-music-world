/**
 * City materials (04-default-template requirement 5). All unlit, so the look does not depend on scene lights.
 *
 * - Buildings: `MeshBasicMaterial` with instance colors, extended with `onBeforeCompile` to draw lit windows. The
 *   window grid is measured in plate metres on the instance-scaled local position, so windows never stretch with the
 *   building height; each building gets its own lit pattern from its position. Three.js keeps its instancing,
 *   multiview and color chunks.
 * - Spikes: additive, depth-write off, vertex colors fading toward the top of each needle (equalizer glow).
 */
import { AdditiveBlending, Color, DataTexture, LinearFilter, MeshBasicMaterial, RedFormat, type IUniform } from 'three';
import {
  BUILDING_ROOF_LIGHT,
  BUILDING_WALL_LIGHT,
  BUILDING_WINDOW_LIT_RATE,
  BUILDING_WINDOW_SIZE,
  BUILDING_WINDOW_WHITE,
} from '../constants';

const f = (v: number) => v.toFixed(4);

/**
 * The light the glass of the buildings reflects: the colour of the aurora (set by the sky view, following the music) and
 * how hard the last beat hit. One shared object, read by every building material, so the windows pick up the sky live.
 */
export const GLASS_LIGHT = { color: new Color('#5dffb4'), pulse: { value: 0 }, shine: { value: 0 } };
const GLASS_COLOR_UNIFORM = { value: GLASS_LIGHT.color };

export const WINDOW_VERTEX_HEAD = /* glsl */ `
varying vec3 vMwLocal;
varying vec3 vMwNormal;
varying vec3 vMwSeed;
varying float vMwHeight;
varying vec3 vMwWorldPos;
varying vec3 vMwWorldNormal;
`;

export const WINDOW_VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 mwScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vMwSeed = instanceMatrix[3].xyz;
#else
  vec3 mwScale = vec3(1.0);
  vMwSeed = vec3(0.0);
#endif
vMwLocal = position * mwScale;
vMwNormal = normal;
vMwHeight = mwScale.y;
#ifdef USE_INSTANCING
  mat4 mwWorld = modelMatrix * instanceMatrix;
  vMwWorldNormal = normalize(mat3(mwWorld) * (normal / mwScale));
#else
  mat4 mwWorld = modelMatrix;
  vMwWorldNormal = normalize(mat3(mwWorld) * normal);
#endif
vMwWorldPos = (mwWorld * vec4(position, 1.0)).xyz;
`;

export const WINDOW_FRAGMENT_HEAD = /* glsl */ `
varying vec3 vMwLocal;
varying vec3 vMwNormal;
varying vec3 vMwSeed;
varying float vMwHeight;
varying vec3 vMwWorldPos;
varying vec3 vMwWorldNormal;
uniform vec3 uMwGlass;
uniform float uMwPulse;
uniform float uMwShine;
float mwHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
`;

export function windowFragmentBody(): string {
  return /* glsl */ `
#include <color_fragment>
{
  vec3 tint = diffuseColor.rgb;
  float roof = step(0.5, vMwNormal.y);
  float across = abs(vMwNormal.x) > 0.5 ? vMwLocal.z : vMwLocal.x;
  vec2 cell = vec2(across, vMwLocal.y) / vec2(${f(BUILDING_WINDOW_SIZE.w)}, ${f(BUILDING_WINDOW_SIZE.h)});
  vec2 id = floor(cell);
  vec2 g = fract(cell);
  float inside = step(0.2, g.x) * step(g.x, 0.8) * step(0.22, g.y) * step(g.y, 0.78);
  float h = mwHash(vec3(id, dot(vMwNormal, vec3(1.0, 2.0, 3.0))) + vMwSeed * 7.31);
  // The town shines when the fireflies come down: more windows light up and they all burn brighter.
  float lit = step(${f(1 - BUILDING_WINDOW_LIT_RATE)} - uMwShine * 0.45, h) * inside * (1.0 - roof);
  float up = clamp(vMwLocal.y / max(vMwHeight, 0.001), 0.0, 1.0);
  vec3 wall = mix(tint, vec3(0.35, 0.33, 0.55), 0.12) * ${f(BUILDING_WALL_LIGHT)} * (0.6 + 0.8 * up);
  vec3 win = mix(tint, vec3(1.0), ${f(BUILDING_WINDOW_WHITE)}) * (0.75 + 0.5 * h) * (1.0 + 0.9 * uMwShine);
  // Glass: unlit windows mirror the sky (the aurora, lit by the music) with a fresnel edge and a sharp glint; lit ones glow.
  vec3 mwN = normalize(vMwWorldNormal);
  vec3 mwV = normalize(cameraPosition - vMwWorldPos);
  vec3 mwR = reflect(-mwV, mwN);
  float fres = pow(1.0 - max(dot(mwN, mwV), 0.0), 3.0);
  vec3 skyCol = mix(vec3(0.03, 0.05, 0.1), uMwGlass, smoothstep(-0.15, 0.85, mwR.y));
  float glint = pow(max(mwR.y, 0.0), 6.0) * (0.5 + 0.5 * sin(mwR.x * 9.0 + mwR.z * 7.0));
  vec3 mirror = skyCol * (0.55 + 1.2 * fres) * (1.0 + 0.06 * uMwPulse) + uMwGlass * glint * 0.9;
  float pane = inside * (1.0 - roof) * (1.0 - lit);
  vec3 body = mix(wall, mix(wall * 0.45, mirror, 0.7), pane);
  diffuseColor.rgb = mix(mix(body, win + uMwGlass * fres * 0.25, lit), tint * ${f(BUILDING_ROOF_LIGHT)}, roof);
}
`;
}

/** Building material: instance color = gradient tint; windows, walls and roofs derived from it in the shader. */
export function buildingMaterial(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color: 0xffffff });
  material.onBeforeCompile = (shader) => {
    const uniforms = (shader.uniforms ??= {});
    uniforms.uMwGlass = GLASS_COLOR_UNIFORM;
    uniforms.uMwPulse = GLASS_LIGHT.pulse;
    uniforms.uMwShine = GLASS_LIGHT.shine;
    shader.vertexShader =
      WINDOW_VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', WINDOW_VERTEX_BODY);
    shader.fragmentShader =
      WINDOW_FRAGMENT_HEAD + shader.fragmentShader.replace('#include <color_fragment>', windowFragmentBody());
  };
  material.customProgramCacheKey = () => 'mw-building-windows-v2';
  return material;
}

/**
 * Material of the authored building models (`scripts/blender/build_city.py`): the model keeps its own colours and
 * architecture, lit by a fixed sun from the normal. Only the dark bluish surfaces (glass and curtain wall) get a fine
 * window grid: mirrored sky when dark, warm light when lit. The coarse window shader of the procedural boxes is not used.
 */
export function authoredBuildingMaterial(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  material.onBeforeCompile = (shader) => {
    const uniforms = (shader.uniforms ??= {});
    uniforms.uMwGlass = GLASS_COLOR_UNIFORM;
    uniforms.uMwPulse = GLASS_LIGHT.pulse;
    uniforms.uMwShine = GLASS_LIGHT.shine;
    shader.vertexShader = WINDOW_VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', WINDOW_VERTEX_BODY);
    shader.fragmentShader =
      WINDOW_FRAGMENT_HEAD +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        /* glsl */ `
#include <color_fragment>
{
  vec3 base = diffuseColor.rgb;
  vec3 n = normalize(vMwWorldNormal);
  vec3 sunDir = normalize(vec3(0.45, 0.8, 0.35));
  float sun = max(dot(n, sunDir), 0.0);
  float hemi = mix(0.5, 1.0, n.y * 0.5 + 0.5); // sky light from above, bounced street light from below
  float grime = 0.78 + 0.22 * smoothstep(0.0, 0.5, vMwLocal.y); // soot and shadow near the street
  float shade = (0.42 * hemi + 0.62 * sun) * grime + 0.1;
  // Models are smooth shaded: the facing axis must be one steady value per face, or the window cells flicker pixel by pixel.
  vec3 fnq = step(vec3(0.5), abs(vMwNormal)) * sign(vMwNormal);
  float roof = step(0.5, fnq.y);
  float lum = dot(base, vec3(0.299, 0.587, 0.114));
  float glass = step(1.1, base.b / max(base.r, 0.002)) * step(lum, 0.5) * (1.0 - roof);
  float across = abs(fnq.x) > 0.5 ? vMwLocal.z : vMwLocal.x;
  vec2 cell = vec2(across, vMwLocal.y) / vec2(0.042, 0.052);
  vec2 id = floor(cell);
  vec2 g = fract(cell);
  float inside = step(0.18, g.x) * step(g.x, 0.82) * step(0.2, g.y) * step(g.y, 0.8);
  float h = mwHash(vec3(id, dot(fnq, vec3(1.0, 2.0, 3.0))) + vMwSeed * 7.31);
  float lit = step(0.78 - uMwShine * 0.3, h) * inside * glass;
  vec3 mwV = normalize(cameraPosition - vMwWorldPos);
  vec3 mwR = reflect(-mwV, n);
  float fres = pow(1.0 - max(dot(n, mwV), 0.0), 3.0);
  vec3 sky = mix(vec3(0.05, 0.08, 0.13), uMwGlass, smoothstep(-0.15, 0.85, mwR.y));
  float glint = pow(max(dot(mwR, sunDir), 0.0), 18.0);
  vec3 mirror = base * 0.5 + sky * (0.35 + 0.9 * fres) + vec3(1.0, 0.92, 0.75) * glint * 0.9;
  vec3 body = base * shade;
  body = mix(body, mix(body, mirror, 0.65), glass * inside);
  body = mix(body, vec3(1.0, 0.82, 0.5) * (1.1 + 0.6 * uMwShine), lit);
  diffuseColor.rgb = body;
}
`,
      );
  };
  material.customProgramCacheKey = () => 'mw-building-authored-v3';
  return material;
}

/** Equalizer needles: additive glow, brightness from vertex colors (fading to the tips) × instance color. */
export function spikeMaterial(): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
}

/** Wind: peak sideways shift of a treetop, as a share of the footprint, and its speed (rad/s). */
export const FOLIAGE_SWAY = 0.12;
export const FOLIAGE_SWAY_SPEED = 1.7;

/** Foliage material: vertex colors, and a sway that grows with height. `userData.mwTime` is set from the audio clock. */
export function foliageMaterial(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  const time: IUniform<number> = { value: 0 };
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
  material.customProgramCacheKey = () => 'mw-foliage-sway-v1';
  return material;
}

/** Soft round blob (red channel = opacity) used as a contact shadow under objects. */
export function blobShadowTexture(): DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
      data[y * size + x] = Math.round(255 * Math.max(0, 1 - d) ** 1.5);
    }
  }
  const texture = new DataTexture(data, size, size, RedFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Contact shadow material: black, alpha from the blob, no depth write (it lies on the plate). */
export function blobShadowMaterial(map: DataTexture, opacity: number): MeshBasicMaterial {
  return new MeshBasicMaterial({ color: 0x000000, alphaMap: map, transparent: true, opacity, depthWrite: false });
}
