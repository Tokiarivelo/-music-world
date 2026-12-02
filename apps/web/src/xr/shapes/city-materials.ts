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
flat varying vec3 vMwSeed;
varying float vMwHeight;
varying float vMwFoot;
varying vec3 vMwWorldPos;
varying vec3 vMwWorldNormal;
`;

export const WINDOW_VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 mwScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  // A small per-instance seed, never interpolated: large positions fed to a hash flicker pixel by pixel (grain).
  vMwSeed = floor(mod(instanceMatrix[3].xyz * 7.0 + 1000.0, 97.0));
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
flat varying vec3 vMwSeed;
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
// Sine-free hash (Dave Hoskins, MIT): stable in float32, no precision noise for the cell ids and seeds used here.
float mwHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float mwNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = mwHash(vec3(i, 0.0));
  float b = mwHash(vec3(i + vec2(1.0, 0.0), 0.0));
  float c = mwHash(vec3(i + vec2(0.0, 1.0), 0.0));
  float d = mwHash(vec3(i + vec2(1.0, 1.0), 0.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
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
  material.customProgramCacheKey = () => 'mw-building-windows-v3';
  return material;
}

/**
 * Material of the authored building models (`scripts/blender/build_city.py`): the model keeps its own colours and
 * architecture, lit by a fixed sun from the normal. Only the dark bluish surfaces (glass and curtain wall) get a fine
 * window grid: mirrored sky when dark, warm light when lit. The coarse window shader of the procedural boxes is not used.
 */
export function authoredBuildingMaterial(curved = false): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  if (curved) material.defines = { MW_CURVED: '' };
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
#ifdef MW_CURVED
  // Round, oval and faceted towers: columns follow the angle round the axis (one seam at the back), so they never bend.
  float across = atan(vMwLocal.z, vMwLocal.x) * 0.5 * vMwFoot;
#else
  float across = abs(fnq.x) > 0.5 ? vMwLocal.z : vMwLocal.x;
#endif
  vec2 cell = vec2(across, vMwLocal.y) / vec2(0.03, 0.036);
  vec2 id = floor(cell);
  vec2 g = fract(cell);
  // Anti-aliased panes: soft edges one pixel wide; where a cell gets smaller than a few pixels the grid melts into its
  // average (no shimmering, no salt-and-pepper grain at a distance).
  vec2 fw = min(fwidth(cell), vec2(1.0));
  float far = smoothstep(0.22, 0.6, max(fw.x, fw.y));
  vec2 lo = vec2(0.05, 0.12); // thin mullions, a deeper spandrel at each floor slab
  vec2 hi = vec2(0.95, 0.94);
  vec2 inAA = smoothstep(lo - fw, lo + fw, g) * (1.0 - smoothstep(hi - fw, hi + fw, g));
  float coverage = (hi.x - lo.x) * (hi.y - lo.y);
  float pane = mix(inAA.x * inAA.y, coverage, far);
  float faceId = dot(vec3(sign(vMwNormal.x), 0.0, sign(vMwNormal.z)), vec3(1.0, 2.0, 3.0));
  float h = mwHash(vec3(id, faceId) + vMwSeed);
  float h2 = mwHash(vec3(id.yx + 17.0, faceId + vMwSeed.x));
  float h3 = mwHash(vec3(id.x * 0.5, id.y, vMwSeed.z + 5.0));
  // Night: about a third of the windows lit, some whole floors (an office still at work); by day almost none.
  float litShare = mix(0.02, 0.2, uMwNight) + uMwShine * 0.2;
  float floorOn = step(0.9, mwHash(vec3(id.y, faceId, vMwSeed.y + 9.0)));
  float isLit = step(1.0 - litShare, clamp(h + floorOn * 0.45 * uMwNight, 0.0, 1.0));
  float lit = mix(isLit * inAA.x * inAA.y, litShare * coverage, far) * glass;
  // Window light: warm amber in flats, soft neutral white in offices, dimmer toward the floor of the room, a blind
  // drawn part way in some; kept under 1 so it never burns to flat white paper.
  float warmth = 1.0 - smoothstep(1.7, 2.4, base.b / max(base.r, 0.002));
  vec3 warm = vec3(1.0, 0.6, 0.26);
  vec3 office = vec3(1.0, 0.84, 0.58);
  float room = mix(0.55, 1.0, smoothstep(0.1, 0.9, g.y)) * mix(1.0, 0.55, step(g.y, 0.25 + 0.5 * h3) * step(0.6, h3));
  vec3 litCol = mix(office, warm, clamp(warmth * 0.85 + 0.25 * h2, 0.0, 1.0)) * (0.42 + 0.3 * h2) * room * (1.0 + 0.35 * uMwShine);
  // Glass is dark and reflective: the sky from zenith to the glowing horizon, the sun as a hard glint, the street below.
  vec3 mwV = normalize(cameraPosition - vMwWorldPos);
  vec3 mwR = reflect(-mwV, n);
  float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, mwV), 0.0), 5.0);
  float up = smoothstep(-0.05, 0.9, mwR.y);
  vec3 sky = mix(uMwHorizon, uMwZenith, pow(up, 0.55));
  sky = mix(sky, uMwGlass, uMwAurora * (0.35 + 0.15 * clamp(uMwPulse, 0.0, 1.0))); // the aurora, when there is one, tints it
  sky += uMwHorizon * smoothstep(0.3, 0.0, abs(mwR.y - 0.06)) * 0.35; // the bright strip of horizon tall facades catch
  float down = smoothstep(0.02, -0.4, mwR.y);
  sky = mix(sky, vec3(0.9, 0.5, 0.2) * 0.35 * uMwNight + vec3(0.2, 0.22, 0.24) * day, down); // the lit street, the dark ground
  float glint = pow(max(dot(mwR, sunDir), 0.0), mix(40.0, 120.0, uMwWet)) * uMwSun;
  // Each pane sits at a slightly different angle in a real curtain wall: its reflection is a touch brighter or darker.
  float paneTilt = mix(0.9 + 0.2 * h3, 1.0, far);
  vec3 interior = base * 0.18;
  // At night the glass is mostly dark: it mirrors a dim sky and the city glow, never a pale wall of light.
  vec3 mirror = interior + sky * (0.22 + 0.7 * fres + 0.2 * uMwWet) * paneTilt * mix(1.0, 0.42, uMwNight) + uMwSunColor * glint * 1.6;
  vec3 wall = base * shade + streetGlow * base;
  // Facade surface, so walls read as stone, brick and concrete rather than painted card: weathering stains, rain streaks
  // under the sills, brick courses on warm masonry, panel joints on concrete and stone. Every pattern fades into its
  // average where it gets finer than a couple of pixels (no grain, no shimmer).
  vec2 wp = vec2(across, vMwLocal.y);
  float wfw = max(fwidth(wp.x), fwidth(wp.y));
  float opaque = (1.0 - glass) * (1.0 - roof);
  float n1 = mwNoise(wp * vec2(45.0, 20.0) + vMwSeed.xy);
  float n2 = mwNoise(wp * vec2(180.0, 80.0) + vMwSeed.yz) * (1.0 - smoothstep(0.003, 0.008, wfw));
  float streak = smoothstep(0.55, 0.95, mwNoise(vec2(wp.x * 160.0, wp.y * 5.0) + vMwSeed.zx)) * (1.0 - smoothstep(0.002, 0.006, wfw));
  wall *= 1.0 + ((n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.1 - streak * 0.12) * mix(0.5, 1.0, opaque);
  float masonry = step(base.b * 1.2, base.r) * step(base.g, base.r * 0.92) * opaque;
  vec2 bc = vec2(wp.x / 0.0072, wp.y / 0.0032);
  bc.x += 0.5 * mod(floor(bc.y), 2.0);
  vec2 bfw = fwidth(bc);
  float brickFade = 1.0 - smoothstep(0.25, 0.55, max(bfw.x, bfw.y));
  vec2 bg = fract(bc);
  float mortar = max(1.0 - smoothstep(0.06, 0.06 + 2.0 * bfw.y, min(bg.y, 1.0 - bg.y)), 1.0 - smoothstep(0.03, 0.03 + 2.0 * bfw.x, min(bg.x, 1.0 - bg.x)));
  float brickTone = 0.86 + 0.28 * mwHash(vec3(floor(bc), vMwSeed.x + 3.0));
  vec3 brickWall = mix(wall * brickTone, vec3(0.52, 0.5, 0.47) * shade, mortar * 0.8);
  wall = mix(wall, brickWall, masonry * brickFade);
  // Concrete and stone (light, unsaturated): a joint at every floor and every second bay.
  float stoneLike = opaque * (1.0 - masonry) * step(0.28, lum);
  vec2 pc = vec2(wp.x / 0.084, wp.y / 0.052);
  vec2 pfw = fwidth(pc);
  vec2 pg = fract(pc);
  float joint = max(1.0 - smoothstep(0.012, 0.012 + 1.5 * pfw.y, min(pg.y, 1.0 - pg.y)), 1.0 - smoothstep(0.008, 0.008 + 1.5 * pfw.x, min(pg.x, 1.0 - pg.x)));
  float panelTone = 0.94 + 0.12 * mwHash(vec3(floor(pc), vMwSeed.y + 7.0));
  float panelFade = 1.0 - smoothstep(0.2, 0.5, max(pfw.x, pfw.y));
  wall = mix(wall, wall * panelTone * (1.0 - 0.35 * joint), stoneLike * panelFade);
  vec3 frame = wall * 0.4; // dark mullions and transoms
  vec3 body = mix(wall, mix(frame, mirror, pane), glass);
  // Wet stone and metal shine a little too, and spandrels pick the sky at a grazing angle.
  body += (1.0 - glass) * (1.0 - roof) * sky * fres * (0.1 + 0.3 * uMwWet);
  body = mix(body, litCol, lit);
  // Floodlit crowns, lobbies and beacons (bright saturated surfaces) glow once the evening comes.
  float sat = (max(base.r, max(base.g, base.b)) - min(base.r, min(base.g, base.b))) / max(max(base.r, max(base.g, base.b)), 0.001);
  float lamp = smoothstep(0.5, 0.62, lum) * step(0.3, sat) * (1.0 - glass);
  body = mix(body, base * (0.9 + 0.9 * uMwNight + 0.3 * uMwShine), lamp);
  diffuseColor.rgb = body;
}
`,
      );
  };
  material.customProgramCacheKey = () => `mw-building-authored-v7${curved ? '-curved' : ''}`;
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
