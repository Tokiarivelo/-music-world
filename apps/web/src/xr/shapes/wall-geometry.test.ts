import { describe, expect, it } from 'vitest';
import { PLAN_IDS } from '@/engine/base-plan';
import { buildCity, onStreet } from '@/engine/city';
import { buildCityGeometry } from './city-geometry';
import { Builder, DAY_TONE } from './ground-builder';
import { metroLines, metroLoop } from '@/engine/transit';
import { buildPlanGeometry, loopTunnels, wallSegments } from './wall-geometry';

const city = (id: (typeof PLAN_IDS)[number]) => buildCity(7, 84, false, 2, false, 'city', undefined, undefined, undefined, id);

describe('plan walls and keep (14-base-plans 1.2)', () => {
  it('a gate stands where a street crosses a wall, and nowhere else', () => {
    const c = city('citadel');
    for (const w of c.walls) {
      const segs = wallSegments(c, w);
      expect(segs.some((s) => s.gate)).toBe(true);
      expect(segs.some((s) => !s.gate)).toBe(true);
      for (const s of segs) expect(s.gate).toBe(onStreet(c, (s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, 0.2));
    }
  });

  it('the walls add geometry, within the budget, in the one ground mesh', () => {
    for (const id of PLAN_IDS) {
      const c = city(id);
      const b = new Builder(DAY_TONE);
      buildPlanGeometry(b, c);
      const tris = b.indices.length / 3;
      if (c.walls.length > 0 || c.keep > 0) expect(tris, id).toBeGreaterThan(200);
      else expect(tris, id).toBe(0);
      expect(tris, id).toBeLessThan(12000);
      expect(buildCityGeometry(c).index!.count % 3).toBe(0);
    }
  });

  it('the ring plan draws exactly what it drew before', () => {
    const a = buildCityGeometry(buildCity(7, 84, false, 2, false, 'city'));
    const b = buildCityGeometry(city('ring'));
    expect(b.index!.count).toBe(a.index!.count);
  });

  it('a metro line that crosses a wall runs through a tunnel: a lintel above the train, the street left open', () => {
    const base = city('districts'); // a walled plan that keeps its grid, so the metro runs
    const c = { ...base, walls: base.walls.map((w) => ({ ...w, height: 2 })) }; // walls taller than the train
    const lines = metroLines(c);
    expect(lines.length).toBeGreaterThan(0);
    const plain = new Builder(DAY_TONE);
    buildPlanGeometry(plain, c);
    const tunnelled = new Builder(DAY_TONE);
    buildPlanGeometry(tunnelled, c, lines);
    expect(tunnelled.indices.length).toBeGreaterThan(plain.indices.length);
    expect(tunnelled.indices.length / 3).toBeLessThan(12000);
  });
});

describe('metro loop under walls (14-base-plans 8.5)', () => {
  it('draws a lintel wherever the loop crosses a wall, and nothing when it does not', () => {
    for (const id of PLAN_IDS) {
      const c = city(id);
      const loop = metroLoop(c);
      if (!loop) continue;
      const b = new Builder(DAY_TONE);
      let tunnels = 0;
      for (const w of c.walls) tunnels += loopTunnels(b, c, w, loop);
      expect(b.indices.length > 0, id).toBe(tunnels > 0);
    }
  });
  it('a synthetic loop that crosses the citadel walls gets one lintel per crossing', () => {
    const c = city('citadel');
    const w = c.walls[0]!;
    const r0 = w.radius - 0.8;
    const r1 = w.radius + 0.8;
    const pts: [number, number][] = [[r0, 0], [r1, 0], [r1, 0.3], [r0, 0.3], [r0, 0]];
    const cum = [0, 1.6, 1.9, 3.5, 3.8];
    const b = new Builder(DAY_TONE);
    const n = loopTunnels(b, c, w, { id: 'C', pts, cum, length: 3.8, height: 0.2, stations: [], pillars: [] });
    expect(n).toBe(2);
    expect(b.indices.length / 3).toBeGreaterThan(10);
  });
});
