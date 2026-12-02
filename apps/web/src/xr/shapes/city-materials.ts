/**
 * City materials (04-default-template requirement 5). All unlit, so the look does not depend on scene lights.
 *
 * - Buildings: `MeshBasicMaterial` with instance colors, extended with `onBeforeCompile` to draw lit windows. The
 *   window grid is measured in plate metres on the instance-scaled local position, so windows never stretch with the
 *   building height; each building gets its own lit pattern from its position. Three.js keeps its instancing,
 *   multiview and color chunks.
 * - Spikes: additive, depth-write off, vertex colors fading toward the top of each needle (equalizer glow).
 */
import { AdditiveBlending, Color, DataTexture, LinearFilter, MeshBasicMaterial, RedFormat, Vector3, type IUniform } from 'three';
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
export const GLASS_LIGHT = {
  color: new Color('#5dffb4'),
  /** 1 while an aurora sky hangs over the world (it tints the mirrored sky), 0 otherwise. */
  aurora: { value: 0 },
  pulse: { value: 0 },
  shine: { value: 0 },
  /**
   * What the glass of a city really mirrors (set every frame by the weather view from the template's sky, the sun and
   * the rain): where the sun is and its colour, the glow of the horizon and the zenith of the sky, how much sun is
   * left behind the clouds (`sun`, 0..1), how wet the facades are (`wet`, 0..1: rain makes glass and stone shine), and
   * how dark the evening is (`night`, 0..1: windows light up, the street glow shows in the lower floors).
   */
  sunDir: new Vector3(0.45, 0.8, 0.35).normalize(),
  sunColor: new Color('#ffe2b0'),
  horizon: new Color('#ff9a5a'),
  zenith: new Color('#0d1a3a'),
  sun: { value: 0.6 },
  wet: { value: 0 },
  night: { value: 0.85 },
};
const GLASS_COLOR_UNIFORM = { value: GLASS_LIGHT.color };
const GLASS_SKY_UNIFORMS = {
  uMwSunDir: { value: GLASS_LIGHT.sunDir },
  uMwSunColor: { value: GLASS_LIGHT.sunColor },
  uMwHorizon: { value: GLASS_LIGHT.horizon },
  uMwZenith: { value: GLASS_LIGHT.zenith },
  uMwSun: GLASS_LIGHT.sun,
  uMwWet: GLASS_LIGHT.wet,
  uMwNight: GLASS_LIGHT.night,
  uMwAurora: GLASS_LIGHT.aurora,
};

export const WINDOW_VERTEX_HEAD = /* glsl */ `
varying vec3 vMwLocal;
varying vec3 vMwNormal;
varying vec3 vMwSeed;
varying float vMwHeight;
varying float vMwFoot;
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
vMwFoot = max(mwScale.x, mwScale.z);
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
varying float vMwFoot;
varying vec3 vMwWorldPos;
varying vec3 vMwWorldNormal;
uniform vec3 uMwGlass;
uniform float uMwPulse;
uniform float uMwShine;
uniform vec3 uMwSunDir;
uniform vec3 uMwSunColor;
uniform vec3 uMwHorizon;
uniform vec3 uMwZenith;
uniform float uMwSun;
uniform float uMwWet;
uniform float uMwNight;
uniform float uMwAurora;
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
    Object.assign(uniforms, GLASS_SKY_UNIFORMS);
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
  vec3 sunDir = normalize(uMwSunDir);
  float day = 1.0 - uMwNight;
  float sun = max(dot(n, sunDir), 0.0) * uMwSun;
  float hemi = mix(0.5, 1.0, n.y * 0.5 + 0.5); // sky light from above, bounced street light from below
  float grime = 0.78 + 0.22 * smoothstep(0.0, 0.5, vMwLocal.y); // soot and shadow near the street
  // Day: sun and sky. Night: a dim blue sky light, and the warm glow of the street on the lower floors and facing walls.
  float shade = ((0.42 * hemi + 0.62 * sun) * mix(1.0, 0.34, uMwNight)) * grime + 0.1 * mix(1.0, 0.5, uMwNight);
  vec3 streetGlow = vec3(1.0, 0.56, 0.2) * uMwNight * (1.0 - smoothstep(0.0, 0.9, vMwLocal.y)) * (0.25 + 0.5 * (1.0 - abs(n.y)));
  // Models are smooth shaded: the facing axis must be one steady value per face, or the window cells flicker pixel by pixel.
  vec3 fnq = step(vec3(0.5), abs(vMwNormal)) * sign(vMwNormal);
  float roof = step(0.5, fnq.y);
  float lum = dot(base, vec3(0.299, 0.587, 0.114));
  float glass = step(1.1, base.b / max(base.r, 0.002)) * step(lum, 0.5) * (1.0 - roof);
  // Curved facades (round and bowed towers): the cell grid follows the arc (the angle of the normal times the radius).
  float curved = smoothstep(0.1, 0.35, min(abs(vMwNormal.x), abs(vMwNormal.z)));
  float flatAcross = abs(fnq.x) > 0.5 ? vMwLocal.z : vMwLocal.x;
  float arcAcross = atan(vMwNormal.z, vMwNormal.x) * 0.5 * vMwFoot;
  float across = mix(flatAcross, arcAcross, curved);
  vec2 cell = vec2(across, vMwLocal.y) / vec2(0.042, 0.052);
  vec2 id = floor(cell);
  vec2 g = fract(cell);
  float inside = step(0.14, g.x) * step(g.x, 0.86) * step(0.16, g.y) * step(g.y, 0.84);
  float h = mwHash(vec3(id, dot(vec3(sign(vMwNormal.x), 0.0, sign(vMwNormal.z)), vec3(1.0, 2.0, 3.0))) + vMwSeed * 7.31);
  float h2 = mwHash(vec3(id.yx, vMwSeed.x * 3.7 + 1.3));
  // Evening: about half of the glass is lit (offices cool white, flats warm), a few whole floors burn bright; by day a few.
  float litShare = mix(0.1, 0.56, uMwNight) + uMwShine * 0.3;
  float floorOn = step(0.7, mwHash(vec3(id.y, vMwSeed.xz * 5.1)));
  float lit = step(1.0 - litShare, clamp(h + floorOn * 0.35 * uMwNight, 0.0, 1.0)) * inside * glass;
  vec3 warm = vec3(1.0, 0.8, 0.46);
  vec3 cool = vec3(0.78, 0.9, 1.0);
  float warmth = 1.0 - smoothstep(1.7, 2.4, base.b / max(base.r, 0.002)); // blue curtain wall = offices (cool light), grey-teal glazing = flats (warm light)
  vec3 litCol = mix(cool, warm, clamp(warmth * 0.9 + 0.1 * h2, 0.0, 1.0)) * (0.9 + 0.7 * h2) * (1.0 + 0.6 * uMwShine);
  // Glass mirrors the sky (zenith to a glowing horizon), the sun with a hard glint, and the lit street below.
  vec3 mwV = normalize(cameraPosition - vMwWorldPos);
  vec3 mwR = reflect(-mwV, n);
  float fres = pow(1.0 - max(dot(n, mwV), 0.0), 3.0);
  float up = smoothstep(-0.05, 0.9, mwR.y);
  vec3 sky = mix(uMwHorizon, uMwZenith, pow(up, 0.55));
  sky = mix(sky, uMwGlass, uMwAurora * (0.35 + 0.15 * clamp(uMwPulse, 0.0, 1.0))); // the aurora, when there is one, tints it
  float band = smoothstep(0.35, 0.0, abs(mwR.y - 0.08)); // the bright strip of the horizon the tall facades catch
  sky += uMwHorizon * band * 0.55;
  float down = smoothstep(0.0, -0.5, mwR.y);
  sky = mix(sky, vec3(1.0, 0.6, 0.24) * (0.45 + 0.5 * sin(mwR.x * 23.0 + mwR.z * 17.0) * 0.5 + 0.25) * uMwNight + vec3(0.25, 0.3, 0.36) * day * 0.5, down);
  float glint = pow(max(dot(mwR, sunDir), 0.0), mix(18.0, 60.0, 1.0 - uMwWet * 0.5)) * uMwSun;
  float wet = uMwWet;
  vec3 mirror = base * 0.35 + sky * (0.38 + 1.0 * fres + 0.35 * wet) + uMwSunColor * glint * (1.2 + wet);
  vec3 body = base * shade + streetGlow * base;
  body = mix(body, mix(body, mirror, 0.72 + 0.2 * wet), glass * inside);
  // Wet stone and metal shine a little too, and the spandrels between the windows pick the sky at a grazing angle.
  body += (1.0 - glass) * (1.0 - roof) * sky * fres * (0.12 + 0.35 * wet);
  body = mix(body, litCol * (1.1 + 0.6 * uMwShine), lit);
  // Floodlit crowns, lobbies and beacons (bright saturated surfaces) glow once the evening comes.
  float sat = (max(base.r, max(base.g, base.b)) - min(base.r, min(base.g, base.b))) / max(max(base.r, max(base.g, base.b)), 0.001);
  float lamp = smoothstep(0.5, 0.62, lum) * step(0.3, sat) * (1.0 - glass);
  body = mix(body, base * (1.1 + 1.5 * uMwNight + 0.5 * uMwShine), lamp);
  diffuseColor.rgb = body;
}
`,
      );
  };
  material.customProgramCacheKey = () => 'mw-building-authored-v4';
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
