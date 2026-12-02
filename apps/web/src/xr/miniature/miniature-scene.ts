/**
 * A world in miniature (14-base-plans phase 2): the ground of a template (streets, walls, fields), its water, its ring of
 * mountains and a small house on every lot, as plain vertex-coloured geometry in plate metres. Pure: no WebGL, no scene,
 * so it is the same for every viewer and can be tested. A template without a town (sea, sky, space) shows a round plate.
 */
import { BufferGeometry, Color } from 'three';
import type { PlanId } from '@/engine/base-plan';
import { BUILDING_VARIANT_FOOTPRINT, BUILDING_VARIANT_HEIGHT, cityOf, templateHasCity, type City } from '@/engine/city';
import type { Template } from '@/templates/generated';
import { buildCityGeometry, buildWaterGeometry } from '../shapes/city-geometry';
import { Builder, DAY_TONE, pyramid } from '../shapes/ground-builder';
import { buildTerritory } from '../shapes/territory-geometry';

export interface MiniatureWorld {
  readonly ground: BufferGeometry;
  readonly water: BufferGeometry | null;
  readonly houses: BufferGeometry;
  readonly mountains: BufferGeometry | null;
  /** Radius of the part worth framing (the town and its river), plate metres. */
  readonly radius: number;
  /** Colour behind the miniature. */
  readonly background: string;
  readonly plan: PlanId;
  readonly houseCount: number;
}

/** Most houses drawn: a big town stays light enough for a thumbnail. */
export const MAX_MINIATURE_HOUSES = 1500;
const SEED = 1;
const WALL = ['#f1e6d0', '#e8d3b0', '#dcc7a1', '#efe0c4'] as const;

const hash = (n: number): number => {
  const v = Math.sin(n * 91.7 + 13.1) * 43758.5453;
  return v - Math.floor(v);
};

/** The template with another plan (`ring` or null = the plain base). */
export function withPlanOf(template: Template, plan: PlanId | null): Template {
  const g = template.generators;
  return { ...template, generators: { bridge: g?.bridge ?? null, land: g?.land ?? null, roads: g?.roads ?? null, rail: g?.rail ?? null, plan: plan && plan !== 'ring' ? plan : null } };
}

function house(b: Builder, x: number, z: number, yaw: number, w: number, d: number, h: number, wall: Color, roof: Color): void {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const p = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  const corners = [p(-w, -d), p(w, -d), p(w, d), p(-w, d)] as const;
  for (let i = 0; i < 4; i += 1) {
    const [x0, z0] = corners[i]!;
    const [x1, z1] = corners[(i + 1) % 4]!;
    b.wall(x0, z0, x1, z1, 0, h, wall);
  }
  const base = corners.map(([cx, cz]) => b.vertex(cx, h, cz, roof)) as [number, number, number, number];
  const apex = b.vertex(x, h + Math.min(w, d) * 1.1, z, roof);
  for (let i = 0; i < 4; i += 1) b.indices.push(base[i]!, base[(i + 1) % 4]!, apex, base[i]!, apex, base[(i + 1) % 4]!);
}

function houses(city: City, template: Template): { geometry: BufferGeometry; count: number } {
  const b = new Builder(DAY_TONE);
  const { primary, accent, secondary } = template.palette;
  const roofs = [new Color(primary), new Color(accent), new Color(secondary), new Color(primary).lerp(new Color(accent), 0.5)];
  const lots = city.lots.slice(0, MAX_MINIATURE_HOUSES);
  lots.forEach((lot, i) => {
    const fp = Math.min(0.5, (BUILDING_VARIANT_FOOTPRINT[lot.variant] ?? 0.4) * 0.9);
    const h = 0.14 + (BUILDING_VARIANT_HEIGHT[lot.variant] ?? 0.5) * 0.4;
    house(b, lot.x, lot.z, lot.yaw, fp / 2, fp / 2.4, h, new Color(WALL[Math.floor(hash(i) * WALL.length)]!), roofs[Math.floor(hash(i + 0.5) * roofs.length)]!);
  });
  // The keep of a plan stands on its plinth: a taller tower.
  if (city.keep > 0) {
    house(b, 0, 0, 0, 0.3, 0.3, 0.55, new Color('#d8d2c4'), new Color(primary));
  }
  return { geometry: b.geometry(), count: lots.length + (city.keep > 0 ? 1 : 0) };
}

function plate(template: Template): BufferGeometry {
  const b = new Builder(DAY_TONE);
  const ground = new Color(template.palette.terrain);
  const sides = 48;
  const r = template.terrain.size * 0.5;
  const centre = b.vertex(0, 0, 0, ground);
  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const v0 = b.vertex(Math.cos(a0) * r, 0, Math.sin(a0) * r, ground);
    const v1 = b.vertex(Math.cos(a1) * r, 0, Math.sin(a1) * r, ground);
    b.indices.push(centre, v1, v0, centre, v0, v1);
  }
  const rock = new Color(template.palette.primary).lerp(ground, 0.5);
  for (let k = 0; k < 7; k += 1) {
    const a = (k / 7) * Math.PI * 2 + 0.4;
    pyramid(b, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 0.5, 0.5, 0, 0.9 + hash(k) * 0.8, rock);
  }
  return b.geometry();
}

/** The miniature of a template, optionally with another ground plan than its own. */
export function buildMiniature(template: Template, plan?: PlanId | null): MiniatureWorld {
  const shown = plan === undefined ? template : withPlanOf(template, plan);
  const background = template.palette.background;
  if (!templateHasCity(shown)) {
    return { ground: plate(shown), water: null, houses: new BufferGeometry(), mountains: null, radius: shown.terrain.size * 0.7, background, plan: 'ring', houseCount: 0 };
  }
  const city = cityOf(shown, SEED);
  const built = houses(city, shown);
  const territory = buildTerritory(city, SEED, { terrain: shown.palette.terrain, background });
  return {
    ground: buildCityGeometry(city),
    water: buildWaterGeometry(city),
    houses: built.geometry,
    mountains: territory.geometry,
    radius: Math.max(city.reach, city.half) * 1.05,
    background,
    plan: city.plan,
    houseCount: built.count,
  };
}

/** Free the geometry of a miniature. */
export function disposeMiniature(world: MiniatureWorld): void {
  for (const g of [world.ground, world.water, world.houses, world.mountains]) g?.dispose();
}
