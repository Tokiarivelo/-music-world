/**
 * Farmland of a base plan: the ring between the built disc and the river, drawn as a patchwork of fields (ground colour
 * only, no objects, no collision). Streets run on across it. One merged part of the ground mesh.
 */
import { Color } from 'three';
import { onStreet, type City } from '@/engine/city';
import type { Builder } from './ground-builder';

const Y_FIELD = 0.0035;
const FIELDS = [new Color('#c9b458'), new Color('#8fae4e'), new Color('#b08a4a'), new Color('#a3b85a'), new Color('#d3c06a'), new Color('#7f9f48')] as const;
const HEDGE = new Color('#5f7d3a');
const RADIAL_STEP = 1.6;
const ARC_STEP = 2.3;
const GAP = 0.07;

const hash = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Does the plan leave farmland (a built disc clearly smaller than the river bank)? */
export const hasFarmland = (city: Pick<City, 'plan' | 'built' | 'limit'>): boolean => city.plan !== 'ring' && city.limit - city.built > RADIAL_STEP;

export function buildFarmland(b: Builder, city: City): void {
  if (!hasFarmland(city)) return;
  const rings = Math.max(1, Math.round((city.limit - city.built - 0.3) / RADIAL_STEP));
  const step = (city.limit - city.built - 0.3) / rings;
  for (let i = 0; i < rings; i += 1) {
    const r0 = city.built + 0.3 + i * step;
    const r1 = r0 + step;
    const rm = (r0 + r1) / 2;
    const n = Math.max(12, Math.round((2 * Math.PI * rm) / ARC_STEP));
    for (let k = 0; k < n; k += 1) {
      const a0 = (k / n) * Math.PI * 2;
      const a1 = ((k + 1) / n) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      if (onStreet(city, Math.cos(am) * rm, Math.sin(am) * rm, 0.25)) continue; // the road runs on across the fields
      const colour = FIELDS[Math.floor(hash(i, k) * FIELDS.length)]!;
      const da = (GAP / rm) * 0.5;
      const p = (r: number, a: number): [number, number, number] => [Math.cos(a) * r, Y_FIELD, Math.sin(a) * r];
      const q: Array<[number, number, number]> = [p(r0 + GAP, a0 + da), p(r0 + GAP, a1 - da), p(r1 - GAP, a1 - da), p(r1 - GAP, a0 + da)];
      b.quad(q, colour);
      // A hedge line along the outer side of every second field.
      if ((k + i) % 2 === 0) b.quad([p(r1 - GAP, a0 + da), p(r1 - GAP, a1 - da), [q[2]![0], Y_FIELD + 0.004, q[2]![2]], [q[3]![0], Y_FIELD + 0.004, q[3]![2]]], HEDGE);
    }
  }
}
