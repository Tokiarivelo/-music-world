/**
 * Material of the bridges: lit, flat shaded, with a procedural surface per kind of material (`Builder.kind`): dressed
 * stone blocks, boards, cobbles, asphalt, painted steel, shingles. The pattern is drawn in the fragment shader from
 * the position on the surface (no UV, no texture file) and multiplies the vertex colour. Like the rest of the city it
 * only shows inside the radius the music has reached (`reveal`).
 */
import { MeshStandardMaterial, type IUniform } from 'three';

export const MAT = { plain: 0, stone: 1, boardsX: 2, boardsZ: 3, cobble: 4, asphalt: 5, steel: 6, shinglesX: 7, shinglesZ: 8 } as const;

const PATTERN = /* glsl */ `
float mwHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mwNoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mwHash(i), mwHash(i + vec2(1.0, 0.0)), f.x), mix(mwHash(i + vec2(0.0, 1.0)), mwHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 mwPattern(vec3 p, vec3 n, float kind){
  bool up = abs(n.y) > 0.6;
  float along = abs(n.x) > abs(n.z) ? p.z : p.x;
  vec2 uv = up ? p.xz : vec2(along, p.y);
  float g = mwNoise(uv * 120.0) * 0.5 + mwNoise(uv * 380.0) * 0.5;
  if (kind < 0.5) return vec3(0.88 + 0.24 * g);
  if (kind < 1.5) {
    vec2 q = uv / vec2(0.07, 0.03);
    q.x += floor(q.y) * 0.63;
    vec2 cell = floor(q); vec2 f = fract(q);
    float mortar = min(1.0, step(f.x, 0.07) + step(f.y, 0.12));
    float tone = 0.74 + 0.5 * mwHash(cell);
    float chip = mwNoise(uv * 60.0 + cell);
    return vec3(mix(tone * (0.8 + 0.4 * g) * (0.9 + 0.2 * chip), 0.42, mortar));
  }
  if (kind < 3.5) {
    float s = up ? (kind < 2.5 ? p.z : p.x) : along;
    float w = 0.02;
    float i = floor(s / w); float f = fract(s / w);
    float edge = smoothstep(0.0, 0.12, f) * smoothstep(1.0, 0.88, f);
    float tone = 0.72 + 0.4 * mwHash(vec2(i, 3.0));
    float grain = 0.82 + 0.3 * mwNoise(vec2(s * 70.0, (up ? p.x + p.z : p.y) * 5.0));
    return vec3(tone * grain * (0.5 + 0.5 * edge));
  }
  if (kind < 4.5) {
    vec2 q = uv / 0.03; q.x += floor(q.y) * 0.5;
    vec2 cell = floor(q); vec2 f = fract(q) - 0.5;
    float stone = smoothstep(0.58, 0.34, length(f * vec2(1.0, 1.2)));
    return vec3(mix(0.38, 0.72 + 0.4 * mwHash(cell), stone));
  }
  if (kind < 5.5) return vec3((0.82 + 0.34 * mwNoise(uv * 450.0)) * (0.92 + 0.16 * mwNoise(uv * 25.0)));
  if (kind < 6.5) {
    float rivet = step(0.9, fract(uv.x * 40.0)) * step(0.9, fract(uv.y * 40.0));
    return vec3((0.9 + 0.12 * mwNoise(vec2(uv.x * 260.0, uv.y * 6.0))) * (1.0 - 0.25 * rivet));
  }
  float s = kind < 7.5 ? p.z : p.x;
  float t = kind < 7.5 ? p.x : p.z;
  float row = floor(s / 0.022); float f = fract(s / 0.022);
  float col = floor((t + row * 0.017) / 0.034); float ft = fract((t + row * 0.017) / 0.034);
  float tone = 0.7 + 0.5 * mwHash(vec2(col, row));
  return vec3(tone * (0.55 + 0.45 * smoothstep(0.0, 0.5, f)) * (0.7 + 0.3 * smoothstep(0.0, 0.1, ft) * smoothstep(1.0, 0.9, ft)));
}
`;

export interface BridgeMaterial extends MeshStandardMaterial {
  userData: { reveal: IUniform<number> };
}

export function bridgeMaterial(): BridgeMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88, metalness: 0.04, emissive: 0x20232a }) as BridgeMaterial;
  const reveal: IUniform<number> = { value: 1e6 };
  material.userData.reveal = reveal;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uReveal = reveal;
    shader.vertexShader =
      'attribute float aMat;\nvarying float vMat;\nvarying vec3 vObj;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;\nvObj = transformed;');
    shader.fragmentShader =
      `uniform float uReveal;\nvarying float vMat;\nvarying vec3 vObj;\n${PATTERN}\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nif (length(vObj.xz) > uReveal) discard;\nvec3 mwN = normalize(cross(dFdx(vObj), dFdy(vObj)));\ndiffuseColor.rgb *= mwPattern(vObj, mwN, vMat);',
      );
  };
  material.customProgramCacheKey = () => 'mw-bridge-v1';
  return material;
}
