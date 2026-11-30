import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_ANALYSIS as demo } from '@/engine/__fixtures__/demo-analysis';
import { buildSpawnPlan } from '@/engine/spawn-plan';
import { TemplateSchema } from '@/templates/generated';
import { hasModel, isNaturalModel } from '@/xr/shapes/model-catalog';

const FILE = resolve(__dirname, '../../../../api/music_world/templates/infrastructure/featured/rustic-village.json');
const VILLAGE = TemplateSchema.parse(JSON.parse(readFileSync(FILE, 'utf8')));

describe('rustic-village featured template', () => {
  it('validates against music-world.template.v1 and wires every village recipe to a natural Blender model', () => {
    expect(VILLAGE.id).toBe('rustic-village');
    expect(VILLAGE.fx.material).toBe('polished');
    expect(VILLAGE.recipes).toHaveLength(14);
    for (const recipe of VILLAGE.recipes) {
      const kind = `recipe:${recipe.name}`;
      expect(hasModel(kind)).toBe(true);
      expect(isNaturalModel(kind)).toBe(true);
    }
  });

  it('stands only trees and bushes before the first note: the notes build the houses and the props one by one', () => {
    const plan = buildSpawnPlan(demo, VILLAGE, 1);
    const sceneryKinds = new Set(plan.records.slice(0, plan.sceneryCount).map((r) => r.kind));
    expect([...sceneryKinds].every((k) => ['tree', 'conifer', 'bush', 'cloud'].includes(k))).toBe(true);
    const built = new Set(plan.records.slice(plan.sceneryCount).map((r) => r.kind));
    expect(built.has('recipe:village_cottage')).toBe(true);
  });
});
