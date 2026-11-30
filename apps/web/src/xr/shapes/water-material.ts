/**
 * Water of the city lakes: the reveal material plus a gentle swell (two crossing wave trains that glint) and, when the
 * viewer wades through, rings spreading from the feet. Positions are plate metres in the mesh's frame (`vMwPlate`).
 */
import { Vector3, type MeshBasicMaterial } from 'three';
import { domeStore } from '../dome-store';
import { waterState } from '../water-store';
import { revealMaterial } from './reveal-material';

export function waterMaterial(parameters: ConstructorParameters<typeof MeshBasicMaterial>[0] = {}): MeshBasicMaterial {
  const material = revealMaterial(parameters);
  const uTime = { value: 0 };
  const uWalker = { value: new Vector3() };
  const uFrozen = { value: 0 };
  (material.userData as Record<string, unknown>).water = { time: uTime, walker: uWalker, frozen: uFrozen };
  const reveal = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    reveal.call(material, shader, renderer);
    shader.uniforms.uTime = uTime;
    shader.uniforms.uWalker = uWalker;
    shader.uniforms.uFrozen = uFrozen;
    shader.vertexShader =
      'varying vec3 vMwView;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMwView = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;');
    // Calm lake water like a photograph: the surface mirrors the haze of the sky more and more towards the horizon
    // (Fresnel), shows the deep teal body below it near the viewer, and only fine, stretched ripples break the mirror.
    // No big blotches: they read as clouds. Frozen (snow landscape): pale blue ice with a few cracks, no motion.
    shader.fragmentShader =
      'uniform float uTime;\nuniform vec3 uWalker;\nuniform float uFrozen;\nvarying vec3 vMwView;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 mwV = normalize(vMwView);
vec2 mwP = vMwPlate;
float mwRip = sin(mwP.x * 61.0 + sin(mwP.y * 23.0) * 1.7 + uTime * 0.8) * 0.5
  + sin(mwP.y * 89.0 - mwP.x * 31.0 - uTime * 1.1) * 0.35
  + sin(dot(mwP, vec2(17.0, 43.0)) + uTime * 0.5) * 0.15;
float mwGraze = clamp(-mwV.y + mwRip * 0.012, 0.0, 1.0);
float mwFres = 0.03 + 0.97 * pow(1.0 - mwGraze, 4.0);
vec3 mwBody = diffuseColor.rgb * vec3(0.5, 0.74, 0.86);
#ifdef USE_FOG
vec3 mwSky = mix(vec3(0.46, 0.7, 0.84), fogColor, 0.22);
#else
vec3 mwSky = vec3(0.46, 0.7, 0.84);
#endif
vec3 mwWater = mix(mwBody, mwSky * (0.9 + 0.06 * mwRip), mwFres);
float mwGlint = smoothstep(0.7, 1.0, mwRip) * mwFres * 0.35;
mwWater += vec3(0.9, 0.95, 1.0) * mwGlint;
float mwD = distance(mwP, uWalker.xy);
float mwRing = sin(mwD * 60.0 - uTime * 5.0) * exp(-mwD * 4.0) * uWalker.z;
mwWater += vec3(0.1, 0.14, 0.18) * max(mwRing, 0.0);
float mwCrack = 1.0 - smoothstep(0.0, 0.02, min(abs(sin(mwP.x * 37.0 + sin(mwP.y * 29.0) * 2.0)), abs(sin(mwP.y * 31.0 - sin(mwP.x * 23.0) * 2.0))));
vec3 mwIce = mix(vec3(0.74, 0.86, 0.94), vec3(0.93, 0.97, 1.0), 0.5 + 0.5 * mwRip) * (1.0 - 0.18 * mwCrack);
mwIce = mix(mwIce, mwSky, mwFres * 0.35);
diffuseColor.rgb = mix(mwWater, mwIce, uFrozen);`,
      );
  };
  material.customProgramCacheKey = () => 'mw-city-water-v2';
  return material;
}

/** Call from the water mesh's `onBeforeRender`: copies the shared state into the material's uniforms. */
export function syncWater(material: MeshBasicMaterial): void {
  const uniforms = (material as unknown as { userData: { water?: { time: { value: number }; walker: { value: Vector3 }; frozen: { value: number } } } }).userData.water;
  if (!uniforms) return;
  uniforms.time.value = waterState.time;
  uniforms.frozen.value = domeStore.settings.landscape === 'snow' ? 1 : 0; // the snow landscape freezes every lake and river
  uniforms.walker.value.set(waterState.walkerX, waterState.walkerZ, waterState.walking);
}
