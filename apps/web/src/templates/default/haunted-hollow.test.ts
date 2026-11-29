import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_ANALYSIS as demo } from '@/engine/__fixtures__/demo-analysis';
import { buildSpawnPlan } from '@/engine/spawn-plan';
import { TemplateSchema } from '@/templates/generated';
import { buildRecipeGeometry } from '@/xr/shapes/recipe-builder';

const FILE = resolve(__dirname, '../../../../api/music_world/templates/infrastructure/featured/haunted-hollow.json');
const HOLLOW = TemplateSchema.parse(JSON.parse(readFileSync(FILE, 'utf8')));

describe('haunted-hollow featured Halloween template', () => {
  it('validates against music-world.template.v1 and builds every custom recipe within budget', () => {
    expect(HOLLOW.id).toBe('haunted-hollow');
    expect(HOLLOW.recipes).toHaveLength(9);
    for (const recipe of HOLLOW.recipes) {
      const geo = buildRecipeGeometry(recipe, HOLLOW.palette);
      expect(geo).not.toBeNull();
      const tris = geo!.index ? geo!.index.count / 3 : geo!.attributes.position!.count / 3;
      expect(tris).toBeGreaterThan(0);
      expect(tris).toBeLessThanOrEqual(recipe.budget.maxTriangles);
    }
  });

  it('builds a full spawn plan from the demo song within instance budget', () => {
    const plan = buildSpawnPlan(demo, HOLLOW, 1);
    const kinds = new Set(plan.records.map((r) => r.kind));
    // The notes build the hollow: ghosts from the voice, monsters from the bass, candles from the chords.
    for (const kind of ['recipe:halloween_ghost', 'recipe:halloween_monster', 'recipe:candle_cluster']) expect(kinds.has(kind)).toBe(true);
    expect(kinds.size).toBeGreaterThanOrEqual(4);
  });
});
