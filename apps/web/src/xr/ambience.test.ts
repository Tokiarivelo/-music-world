import { describe, expect, it } from 'vitest';
import { makeTemplate } from '@/engine/__fixtures__/templates';
import { buildSpawnPlan } from '@/engine/spawn-plan';
import type { EngineAnalysis } from '@/engine/types';
import { ambienceAt, tailAt } from './ambience';

const analysis: EngineAnalysis = { durationSec: 100, tempoBpm: 120, beats: [], chords: [], energy: [], notes: [] };
const plan = buildSpawnPlan(analysis, makeTemplate(), 3);

describe('ambience', () => {
  it('is silent during the song and fully there at the end', () => {
    expect(tailAt(plan, 50)).toBe(0);
    expect(tailAt(plan, 100)).toBe(1);
    expect(tailAt(plan, 92)).toBeGreaterThan(0);
    expect(tailAt(plan, 92)).toBeLessThan(1);
    expect(ambienceAt(plan, 50, 'clear')).toEqual({ rain: 0, thunder: 0, strike: -1 });
  });

  it('stays quiet in fair weather, makes rain in rain and thunder in a storm', () => {
    const fair = ambienceAt(plan, 100, 'clear');
    expect(fair.rain).toBe(0);
    expect(fair.thunder).toBe(0);
    expect(ambienceAt(plan, 100, 'rain').rain).toBeGreaterThan(0.3);
    expect(ambienceAt(plan, 100, 'storm').thunder).toBeGreaterThan(0.3);
  });
});
