import { describe, expect, it } from 'vitest';
import { PLAN_IDS, planOf, BASE_PLANS } from './base-plan';
import { buildCity, onStreet, wallRadius } from './city';

const SIZE = 84;
const build = (id: (typeof PLAN_IDS)[number]) => buildCity(7, SIZE, false, 2, false, 'city', undefined, undefined, undefined, id);

describe('base plans (14-base-plans 1.1)', () => {
  it('knows every id and falls back to the ring', () => {
    expect(planOf('nope').id).toBe('ring');
    expect(planOf(undefined).id).toBe('ring');
    for (const id of PLAN_IDS) expect(BASE_PLANS[id].id).toBe(id);
  });

  it('the ring plan is the town base unchanged', () => {
    const a = buildCity(7, SIZE, false, 2, false, 'city');
    const b = build('ring');
    expect(b.lots).toEqual(a.lots);
    expect(b.streets).toEqual(a.streets);
    expect(b.river).toEqual(a.river);
  });

  it('every plan yields a valid city with lots inside the built disc', () => {
    for (const id of PLAN_IDS) {
      const c = build(id);
      expect(c.plan).toBe(id);
      expect(c.lots.length, id).toBeGreaterThan(20);
      for (const lot of c.lots) expect(Math.hypot(lot.x, lot.z), id).toBeLessThanOrEqual(c.built + 0.2);
      expect(c.built).toBeLessThanOrEqual(c.limit + 1e-6);
    }
  });

  it('plans differ: fewer streets, a smaller built disc, different lots', () => {
    const ring = build('ring');
    for (const id of PLAN_IDS.filter((p) => p !== 'ring')) {
      const c = build(id);
      expect(c.streets.length, id).toBeLessThan(ring.streets.length);
      expect(c.lots.map((l) => `${l.x.toFixed(2)},${l.z.toFixed(2)}`), id).not.toEqual(ring.lots.map((l) => `${l.x.toFixed(2)},${l.z.toFixed(2)}`));
    }
    expect(build('hamlet').built).toBeLessThan(build('districts').built);
  });

  it('keeps the central street of each axis', () => {
    for (const id of PLAN_IDS) {
      const c = build(id);
      if (c.free) continue; // a free plan has no grid, only free roads
      for (const axis of ['x', 'z'] as const) expect(c.streets.some((s) => s.axis === axis && Math.abs(s.at) < 1.1), `${id} ${axis}`).toBe(true);
    }
  });

  it('houses of a radial plan face the centre', () => {
    const c = build('citadel');
    for (const lot of c.lots.slice(0, 40)) {
      const toCentre = Math.atan2(-lot.x, -lot.z);
      const d = Math.abs(Math.atan2(Math.sin(lot.yaw - toCentre), Math.cos(lot.yaw - toCentre)));
      expect(d).toBeLessThan(0.15);
    }
  });

  it('walls: no lot on a wall, the keep stays free and holds the first monument', () => {
    const c = build('citadel');
    expect(c.walls).toHaveLength(3);
    expect(c.keep).toBeGreaterThan(0);
    for (const lot of c.lots) {
      expect(Math.hypot(lot.x, lot.z)).toBeGreaterThan(c.keep);
      const a = Math.atan2(lot.z, lot.x);
      for (const w of c.walls) expect(Math.abs(Math.hypot(lot.x, lot.z) - wallRadius(w, a))).toBeGreaterThan(w.thick);
    }
    expect(c.monuments[0]).toMatchObject({ x: 0, z: 0 });
    expect(build('ring').walls).toHaveLength(0);
  });

  it('citadel walls stand well above the houses, the outer wall the tallest', () => {
    const h = build('citadel').walls.map((w) => w.height);
    expect(h[0]).toBeGreaterThan(1);
    expect(h).toEqual([...h].sort((a, b) => a - b));
  });

  it('walls stay inside the river and the central street runs through a gate', () => {
    for (const id of ['districts', 'citadel', 'bastion'] as const) {
      const c = build(id);
      for (const w of c.walls) {
        for (let k = 0; k < 64; k += 1) expect(wallRadius(w, (k / 64) * Math.PI * 2)).toBeLessThan(c.limit);
      }
      if (c.free) {
        // no grid: a spoke crosses each wall through a gate
        const spoke = c.paths.find((p) => p.kind === 'spoke')!;
        for (const w of c.walls) {
          const at = spoke.pts.find(([x, z]) => Math.abs(Math.hypot(x, z) - w.radius) < 0.3)!;
          expect(onStreet(c, at[0], at[1]), `${id} wall ${w.radius}`).toBe(true);
        }
      } else expect(onStreet(c, 0, 5)).toBe(true);
    }
  });

  it('placement is deterministic in the seed', () => {
    expect(build('districts').lots).toEqual(build('districts').lots);
  });
});

describe('plan ids match the schema (14-base-plans 1.4)', () => {
  it('the TypeScript table and the pydantic enum list the same ids', async () => {
    const { readFileSync } = await import('node:fs');
    const text = readFileSync(`${process.cwd()}/../api/music_world/schemas/template.py`, 'utf8');
    const m = /PlanId = Literal\[(.*?)\]/.exec(text);
    const ids = [...(m?.[1] ?? '').matchAll(/"([a-z]+)"/g)].map((x) => x[1]);
    expect(ids).toEqual([...PLAN_IDS]);
  });
});
