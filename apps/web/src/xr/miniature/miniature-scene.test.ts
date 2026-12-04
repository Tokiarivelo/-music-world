import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAN_IDS } from '@/engine/base-plan';
import { TemplateSchema } from '@/templates/generated';
import { buildMiniature, disposeMiniature, MAX_MINIATURE_HOUSES, withPlanOf } from './miniature-scene';

const DIR = resolve(__dirname, '../../../../api/music_world/templates/infrastructure/featured');
const load = (f: string) => TemplateSchema.parse(JSON.parse(readFileSync(resolve(DIR, `${f}.json`), 'utf8')));
const VILLAGE = load('rustic-village');

describe('buildMiniature (14-base-plans 2.1)', () => {
  it('draws a town for every plan, with houses, ground, water and mountains', () => {
    for (const plan of PLAN_IDS) {
      const m = buildMiniature(VILLAGE, plan);
      expect(m.plan, plan).toBe(plan);
      expect(m.houseCount, plan).toBeGreaterThan(20);
      expect(m.houseCount).toBeLessThanOrEqual(MAX_MINIATURE_HOUSES + 1);
      expect(m.ground.index!.count, plan).toBeGreaterThan(0);
      expect(m.water).not.toBeNull();
      expect(m.mountains).not.toBeNull();
      expect(m.radius).toBeGreaterThan(15);
      // Light enough for a thumbnail.
      expect(m.houses.index!.count / 3, plan).toBeLessThan(60_000);
      disposeMiniature(m);
    }
  });

  it('uses the template own plan unless another is given', () => {
    expect(buildMiniature(load('hill-citadel')).plan).toBe('citadel');
    expect(buildMiniature(load('hill-citadel'), 'island').plan).toBe('island');
    expect(buildMiniature(load('hill-citadel'), null).plan).toBe('ring');
  });

  it('plans look different: another count of houses', () => {
    const counts = new Set(PLAN_IDS.map((p) => buildMiniature(VILLAGE, p).houseCount));
    expect(counts.size).toBeGreaterThan(3);
  });

  it('colours come from the palette of the template', () => {
    const m = buildMiniature(VILLAGE, 'hamlet');
    expect(m.background).toBe(VILLAGE.palette.background);
    expect(m.houses.getAttribute('color').count).toBe(m.houses.getAttribute('position').count);
  });

  it('a world without a town is a round plate with rocks', () => {
    const reef = load('nemo-reef');
    const m = buildMiniature(reef);
    expect(m.water).toBeNull();
    expect(m.houseCount).toBe(0);
    expect(m.ground.index!.count).toBeGreaterThan(0);
  });

  it('withPlanOf keeps the other generators', () => {
    const t = withPlanOf(VILLAGE, 'bastion');
    expect(t.generators?.plan).toBe('bastion');
    expect(withPlanOf(t, 'ring').generators?.plan).toBeNull();
  });
});
