import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_ANALYSIS as demo } from '@/engine/__fixtures__/demo-analysis';
import { buildSpawnPlan } from '@/engine/spawn-plan';
import type { EngineAnalysis, NoteEvent } from '@/engine/types';
import { TemplateSchema } from '@/templates/generated';

const DIR = resolve(__dirname, '../../../../api/music_world/templates/infrastructure/featured');
const load = (file: string) => TemplateSchema.parse(JSON.parse(readFileSync(resolve(DIR, file), 'utf8')));

/** Every stem, pitch and velocity once: a song that plays everything a rule can ask for. */
function everyNote(): EngineAnalysis {
  const notes: NoteEvent[] = [];
  let i = 0;
  for (const stem of ['vocals', 'bass', 'drums', 'other'] as const)
    for (let midi = 30; midi <= 100; midi += 2)
      for (const velocity of [0.1, 0.5, 0.8, 0.97]) {
        notes.push({ id: `n${i}`, time: i * 0.05, duration: 0.3, midi, velocity, stem, chordId: i % 5 === 0 ? 'c1' : null });
        i += 1;
      }
  return { durationSec: 200, tempoBpm: 120, beats: [], chords: [], energy: [], notes };
}

describe('the notes build the world, as in Living City', () => {
  for (const file of ['rustic-village.json', 'haunted-hollow.json', 'enchanted-realm.json', 'living-city.json']) {
    const template = load(file);
    it(`${file}: nothing but vegetation and clouds stands before the first note`, () => {
      const plan = buildSpawnPlan(demo, template, 1);
      const standing = new Set(plan.records.slice(0, plan.sceneryCount).map((r) => r.kind));
      for (const kind of standing) expect(['tree', 'conifer', 'bush', 'cloud', 'car', 'airplane', 'recipe:spooky_tree', 'recipe:magic_tree', 'recipe:giant_mushroom', 'recipe:glow_flower', 'recipe:crystal_cluster']).toContain(kind);
    });
    it(`${file}: every recipe is reachable by some rule (no dead rule hidden behind a wider one)`, () => {
      const plan = buildSpawnPlan(everyNote(), template, 1);
      const built = new Set(plan.records.slice(plan.sceneryCount).map((r) => r.kind));
      const standing = new Set(template.scenery.map((s) => s.kind));
      const missing = template.recipes.map((r) => `recipe:${r.name}`).filter((k) => !built.has(k) && !standing.has(k));
      expect(missing).toEqual([]);
    });
  }
});
