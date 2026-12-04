import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MALL_VARIANT, cityOf, townPool } from '@/engine/city';
import { buildSpawnPlan } from '@/engine/spawn-plan';
import type { Lot } from '@/engine/city';
import { TemplateSchema } from '@/templates/generated';
import { buildingModelsOf } from '@/xr/shapes/model-catalog';

const FILE = resolve(__dirname, '../../../../api/music_world/templates/infrastructure/featured/living-city.json');
const living = TemplateSchema.parse(JSON.parse(readFileSync(FILE, 'utf8')));
const plain = { ...living, id: 'living-city-plain' }; // same template, plain grid (not zoned)

describe('Living City zoned plan', () => {
  for (const seed of [1, 7, 42]) {
    const city = cityOf(living, seed);
    const used = townPool(city, 'building') as readonly Lot[];

    it(`is a compact, built-up city with more parks and fewer trees per block than the plain grid (seed ${seed})`, () => {
      const grid = cityOf(plain, seed); // the plain grid is a wider world: compare per block
      const per = (n: number, c: typeof city): number => n / Math.max(1, c.blocks.length);
      expect(city.lots.length).toBeLessThan(grid.lots.length); // fewer terrains
      expect(per(used.length, city)).toBeGreaterThan(per(townPool(grid, 'building').length, grid)); // built up: more buildings on each block
      expect(city.blocks.filter((b) => b.park).length / city.blocks.length).toBeGreaterThan(grid.blocks.filter((b) => b.park).length / grid.blocks.length);
      expect(per(city.gardens.length, city)).toBeLessThan(per(grid.gardens.length, grid));
    });

    it(`has shopping centres, each alone on its block and always used (seed ${seed})`, () => {
      const malls = city.lots.filter((l) => l.variant === MALL_VARIANT);
      expect(malls.length).toBeGreaterThan(0);
      expect(used.filter((l) => l.variant === MALL_VARIANT).length).toBe(malls.length);
      for (const mall of malls) {
        const p = mall.plot!;
        const inside = city.lots.filter((l) => l !== mall && l.x > p.x0 && l.x < p.x1 && l.z > p.z0 && l.z < p.z1);
        expect(inside).toEqual([]);
      }
    });

    it(`spreads its buildings over many models, none dominant, all authored (seed ${seed})`, () => {
      const models = buildingModelsOf(living.id);
      const counts = new Map<number, number>();
      for (const l of used) counts.set(l.variant, (counts.get(l.variant) ?? 0) + 1);
      expect(counts.size).toBeGreaterThanOrEqual(15);
      for (const [variant, n] of counts) {
        expect(models[variant], `variant ${variant}`).toBeTruthy();
        expect(n / used.length, `variant ${variant}`).toBeLessThan(0.15);
      }
    });
  }

  it('keeps the plain grid for other cities', () => {
    expect(cityOf(plain, 1).lots.some((l) => l.variant > 8)).toBe(false);
  });

  it('mixes its adverts whatever the pitch, one object per note, on far fewer sidewalk spots', () => {
    const notes = Array.from({ length: 120 }, (_, i) => ({ id: `n${i}`, time: i * 0.4, duration: 0.3, midi: 84, velocity: 0.5, stem: 'other' as const, chordId: null }));
    const plan = buildSpawnPlan({ durationSec: 60, tempoBpm: 120, beats: [], chords: [], energy: [], notes }, living, 1);
    const ads = plan.records.filter((r) => ['recipe:led_screen', 'recipe:hologram', 'recipe:ad_column', 'recipe:billboard'].includes(r.kind));
    expect(new Set(ads.map((r) => r.kind)).size).toBe(4);
    for (const r of ads) expect(r.siteTo - r.siteFrom).toBe(1);
    expect(townPool(cityOf(living, 1), 'roadside').length).toBeLessThan(cityOf(plain, 1).roadside.length * 0.5);
  });
});
