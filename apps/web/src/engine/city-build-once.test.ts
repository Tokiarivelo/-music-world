import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_SONG } from '@/features/player/demo/demo-song';
import { TemplateSchema } from '@/templates/generated';
import { cityOf, townPool } from './city';
import { buildSpawnPlan } from './spawn-plan';
import { worldStateAt } from './world-state';

const NY = TemplateSchema.parse(JSON.parse(readFileSync(resolve(__dirname, '../../../api/music_world/templates/infrastructure/featured/new-york-skyline.json'), 'utf8')));

describe('a building is built once (New York, long song)', () => {
  const plan = buildSpawnPlan(DEMO_SONG.analysis, NY, 1);
  const lots = townPool(cityOf(NY, 1)!, 'building').length;

  it('never puts two buildings on the same lot', () => {
    const buildings = plan.records.filter((r) => r.kind === 'building');
    expect(buildings.length).toBeLessThanOrEqual(lots);
    expect(new Set(buildings.map((r) => r.slot)).size).toBe(buildings.length);
  });

  it('never takes a finished building down to build it again, and ends with no site left', () => {
    const last = new Map<number, number>();
    for (let t = 0; t <= plan.durationSec + 5; t += 0.1) {
      for (const s of worldStateAt(plan, t).structures) {
        if (s.kind !== 'building') continue;
        expect(s.growth, `slot ${s.slot} at ${t.toFixed(1)} s`).toBeGreaterThanOrEqual((last.get(s.slot) ?? 0) - 1e-9);
        last.set(s.slot, s.growth);
      }
    }
    const end = worldStateAt(plan, plan.durationSec + 5);
    expect(end.structures.filter((s) => s.kind === 'building' && s.growth < 0.94)).toEqual([]);
  });
});
