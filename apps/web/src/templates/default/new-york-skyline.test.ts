import { rideFraction } from '@/engine/zoo';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { funfairLayout } from '@/engine/funfair';
import { BUILDING_VARIANTS, MALL_VARIANT, cityOf, templateHasCity } from '@/engine/city';
import { cableCar, metroLines } from '@/engine/transit';
import { exitsOf } from '@/xr/shapes/territory-geometry';
import { templateIsCity } from '@/engine/town';
import { TemplateSchema } from '@/templates/generated';
import { AUTHORED_BUILDING_SIZE, buildingModelsOf, isNaturalModel } from '@/xr/shapes/model-catalog';

const FILE = resolve(__dirname, '../../../../api/music_world/templates/infrastructure/featured/new-york-skyline.json');
const NY = TemplateSchema.parse(JSON.parse(readFileSync(FILE, 'utf8')));

describe('new-york-skyline featured template', () => {
  it('is a polished literal city with the Statue of Liberty as a natural-colour monument', () => {
    expect(NY.id).toBe('new-york-skyline');
    expect(NY.fx.material).toBe('polished');
    expect(templateIsCity(NY)).toBe(true);
    expect(templateHasCity(NY)).toBe(true);
    expect(isNaturalModel('recipe:statue_of_liberty')).toBe(true);
    expect(NY.mappings.some((m) => m.spawn === 'recipe:statue_of_liberty')).toBe(true);
  });

  it('draws every one of the seventeen building variants (nine of every city plus eight of its own) from an authored model (no procedural building)', () => {
    const models = buildingModelsOf(NY.id);
    for (let i = 0; i < 17; i += 1) {
      expect(models[i], `variant ${BUILDING_VARIANTS[i] ?? i}`).toBeTruthy();
      expect(existsSync(join(process.cwd(), 'public/models', `${models[i]}.glb`))).toBe(true);
    }
    expect(new Set(Object.values(models)).size).toBe(17);
  });

  it('has wide avenues and rectangular blocks: fewer avenues than cross streets, lots inside their block', () => {
    const city = cityOf(NY, 1)!;
    expect(city.avenueHalf).toBeGreaterThan(city.streetHalf);
    const avenues = new Set(city.streets.filter((s) => s.axis === 'z').map((s) => s.at));
    const crosses = new Set(city.streets.filter((s) => s.axis === 'x').map((s) => s.at));
    expect(avenues.size).toBeLessThan(crosses.size);
    for (const b of city.blocks) expect(b.x1 - b.x0).toBeGreaterThan((b.z1 - b.z0) * 1.5);
    expect(city.lots.length).toBeGreaterThan(50);
    for (const lot of city.lots) {
      const block = city.blocks.find((b) => lot.x > b.x0 && lot.x < b.x1 && lot.z > b.z0 && lot.z < b.z1);
      expect(block, `lot at ${lot.x},${lot.z}`).toBeDefined();
    }
  });

  it('scales the land to the city: a wider river, bigger mountains', () => {
    const city = cityOf(NY, 1)!;
    expect(city.land.river).toBeGreaterThan(2);
    expect(city.land.mountainH).toBeGreaterThan(city.land.mountainR);
    expect(city.river!.halfWidth).toBeGreaterThan(2.5);
    expect(city.lots.every((l) => Math.hypot(l.x, l.z) <= city.limit)).toBe(true);
  });

  it('runs the metro across the whole town and round it, with a cable car and cars', () => {
    const city = cityOf(NY, 1)!;
    const lines = metroLines(city);
    const across = lines.filter((l) => l.id !== 'C');
    expect(across).toHaveLength(2);
    for (const l of across) expect(l.to - l.from).toBeGreaterThan(city.limit * 1.4);
    const ring = lines.filter((l) => l.id === 'C');
    expect(ring).toHaveLength(4);
    for (const l of ring) expect(l.stations.length).toBeGreaterThan(0);
    expect(cableCar(city)).not.toBeNull();
  });

  it('leaves the town only by the four bridges: no other road outside', () => {
    const city = cityOf(NY, 1)!;
    const exits = exitsOf(city);
    expect(exits).toHaveLength(4);
    for (const e of exits) {
      expect(city.bridges.some((b) => !b.closed && b.axis === e.axis && b.at === e.at)).toBe(true);
    }
  });

  it('has a funfair block with every ride inside its estate, the wheel and the carousel turning, and a model file per kind', () => {
    const city = cityOf(NY, 1)!;
    expect(city.funfair).not.toBeNull();
    const f = city.funfair!;
    const items = funfairLayout(f);
    const kinds = new Set(items.map((i) => i.kind));
    for (const k of ['fair_gate', 'fair_ferris_frame', 'fair_ferris_wheel', 'fair_ferris_gondola', 'fair_carousel', 'fair_coaster', 'fair_drop_tower', 'fair_drop_seats', 'fair_big_top']) {
      expect(kinds.has(k), k).toBe(true);
      expect(existsSync(join(process.cwd(), 'public/models', `${k}.glb`))).toBe(true);
    }
    expect(items.filter((i) => i.kind === 'fair_ferris_gondola')).toHaveLength(12);
    const seats = items.find((i) => i.kind === 'fair_drop_seats')!;
    expect(seats.ride).toBeDefined();
    expect(rideFraction(0, seats.ride!.period)).toBe(0);
    expect(rideFraction(seats.ride!.period * 0.6, seats.ride!.period)).toBe(1);
    expect(rideFraction(seats.ride!.period * 0.72, seats.ride!.period)).toBeGreaterThan(0);
    expect(rideFraction(seats.ride!.period * 0.72, seats.ride!.period)).toBeLessThan(1);
    expect(items.filter((i) => i.spin).map((i) => i.kind).sort()).toEqual(['fair_carousel', 'fair_ferris_wheel']);
    for (const i of items) {
      expect(i.x).toBeGreaterThan(f.x0 - 1e-6);
      expect(i.x).toBeLessThan(f.x1 + 1e-6);
      expect(i.z).toBeGreaterThan(f.z0 - 1e-6);
      expect(i.z).toBeLessThan(f.z1 + 1e-6);
    }
  });

  it('Living City draws every variant of its zones from an authored model (no procedural box) and every file exists with a size', () => {
    const models = buildingModelsOf('living-city');
    for (let v = 0; v <= MALL_VARIANT; v += 1) expect(models[v], `variant ${v}`).toBeTruthy();
    expect(new Set(Object.values(models)).size).toBe(Object.keys(models).length); // no model listed twice
    for (const file of Object.values(models)) {
      expect(existsSync(join(process.cwd(), 'public/models', `${file}.glb`)), file).toBe(true);
      expect(AUTHORED_BUILDING_SIZE[file], file).toBeTruthy();
    }
  });

  it('gives every authored building a real size: a share of its lot and the proportions of its model (no needle)', () => {
    for (const file of Object.values(buildingModelsOf(NY.id))) {
      const size = AUTHORED_BUILDING_SIZE[file];
      expect(size, file).toBeDefined();
      expect(size!.fill).toBeGreaterThan(0.7);
      expect(size!.fill).toBeLessThanOrEqual(0.95);
      expect(size!.maxAspect).toBeGreaterThanOrEqual(size!.minAspect);
      expect(size!.maxAspect).toBeLessThan(7.5);
    }
  });

  it('cuts big lots by the urban norm: the Manhattan block pitch (61 m) and about 28 m per lot', () => {
    const city = cityOf(NY, 1);
    const lot = city.lots[0]!;
    const w = lot.plot!.x1 - lot.plot!.x0;
    expect(w).toBeGreaterThan(2.2);
    expect(w).toBeLessThan(3.4);
    expect(city.lots.length).toBeGreaterThan(70);
  });
});
