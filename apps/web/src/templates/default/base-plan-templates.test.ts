import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_ANALYSIS as demo } from '@/engine/__fixtures__/demo-analysis';
import { PLAN_IDS } from '@/engine/base-plan';
import { cityOf } from '@/engine/city';
import { buildSpawnPlan } from '@/engine/spawn-plan';
import { TemplateSchema } from '@/templates/generated';
import { hasModel } from '@/xr/shapes/model-catalog';

const DIR = resolve(__dirname, '../../../../api/music_world/templates/infrastructure/featured');
const FILES: Readonly<Record<string, string>> = { hamlet: 'meadow-hamlet', districts: 'walled-districts', citadel: 'hill-citadel', bastion: 'star-bastion', island: 'lake-isle' };
const load = (id: string) => TemplateSchema.parse(JSON.parse(readFileSync(resolve(DIR, `${id}.json`), 'utf8')));

describe('one featured template per base plan (14-base-plans 1.6)', () => {
  it('every plan but the ring has its template', () => {
    // wheel, organic and spiral are plans to pick in the carousel; they have no featured world of their own
    expect(Object.keys(FILES).sort()).toEqual(PLAN_IDS.filter((p) => p !== 'ring' && p !== 'wheel' && p !== 'organic' && p !== 'spiral').sort());
  });

  for (const [plan, file] of Object.entries(FILES)) {
    describe(file, () => {
      const template = load(file);
      it('names its plan, uses polished authored models and has no zoo', () => {
        expect(template.generators?.plan).toBe(plan);
        expect(template.fx.material).toBe('polished');
        expect(template.recipes.length).toBeGreaterThanOrEqual(8);
        for (const r of template.recipes) expect(hasModel(`recipe:${r.name}`), r.name).toBe(true);
        expect(template.recipes.some((r) => r.name === 'zoo_gate')).toBe(false);
      });
      it('lays the city of its plan, and the music builds houses on its lots', () => {
        const city = cityOf(template, 1);
        expect(city.plan).toBe(plan);
        expect(city.lots.length).toBeGreaterThan(30);
        const spawn = buildSpawnPlan(demo, template, 1);
        const houses = spawn.records.slice(spawn.sceneryCount).filter((r) => r.kind.startsWith('recipe:village_'));
        expect(houses.length).toBeGreaterThan(10);
      });
    });
  }

  it('the plans lay out differently: no two templates share a lot layout', () => {
    const layouts = Object.values(FILES).map((f) => JSON.stringify(cityOf(load(f), 1).lots.slice(0, 12).map((l) => [Math.round(l.x * 10), Math.round(l.z * 10)])));
    expect(new Set(layouts).size).toBe(layouts.length);
  });
});
