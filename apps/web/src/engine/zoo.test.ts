import { describe, expect, it } from 'vitest';
import { buildCity, templateHasZoo } from './city';
import { TOWN_CELLS } from './town';
import { zooLayout } from './zoo';

describe('zoo block', () => {
  it('takes a whole block that no street crosses, and holds the gate, four pens and four animals', () => {
    const town = buildCity(7, 84, false, TOWN_CELLS, true);
    const zoo = town.zoo;
    expect(zoo).not.toBeNull();
    // no street runs through the estate
    for (const s of town.streets) {
      const inside = s.axis === 'x' ? s.at > zoo!.z0 && s.at < zoo!.z1 : s.at > zoo!.x0 && s.at < zoo!.x1;
      expect(inside).toBe(false);
    }
    // no house plot stands in it
    for (const lot of town.lots) {
      const inside = lot.x > zoo!.x0 && lot.x < zoo!.x1 && lot.z > zoo!.z0 && lot.z < zoo!.z1;
      expect(inside).toBe(false);
    }
    const items = zooLayout(zoo!);
    expect(items.filter((i) => i.kind === 'zoo_gate')).toHaveLength(1);
    expect(items.filter((i) => ['elephant', 'giraffe', 'zebra', 'lion'].includes(i.kind))).toHaveLength(4);
    for (const i of items) {
      expect(i.x).toBeGreaterThanOrEqual(zoo!.x0 - 0.01);
      expect(i.x).toBeLessThanOrEqual(zoo!.x1 + 0.01);
      expect(i.z).toBeGreaterThanOrEqual(zoo!.z0 - 0.01);
      expect(i.z).toBeLessThanOrEqual(zoo!.z1 + 0.01);
    }
  });

  it('has no zoo unless asked, and cuts the plots of a town at different widths', () => {
    expect(buildCity(7, 84, false, TOWN_CELLS).zoo).toBeNull();
    expect(templateHasZoo({ recipes: [{ name: 'zoo_gate' }] } as never)).toBe(true);
    const town = buildCity(7, 84, false, TOWN_CELLS);
    const widths = new Set(town.lots.map((l) => Math.round((l.plot!.x1 - l.plot!.x0) * 100)));
    expect(widths.size).toBeGreaterThan(3);
  });
});

describe('the music builds the zoo', () => {
  const zoo = buildCity(7, 84, false, TOWN_CELLS, true).zoo!;
  const items = zooLayout(zoo);
  const stems = ['bass', 'vocals', 'other', 'drums'];
  const notes = Array.from({ length: 200 }, (_, i) => ({ landAt: 1 + i * 0.5, stem: stems[i % 4]! }));

  it('opens with the gate on the first note and brings each animal on a note of its own instrument', async () => {
    const { zooSchedule, ZOO_ANIMAL_STEM } = await import('./zoo');
    const timing = zooSchedule(items, notes);
    const gate = items.findIndex((i) => i.kind === 'zoo_gate');
    expect(timing[gate]!.at).toBe(notes[0]!.landAt);
    items.forEach((it, i) => {
      const stem = ZOO_ANIMAL_STEM[it.kind];
      if (!stem) return;
      const note = notes.find((n) => n.landAt === timing[i]!.at);
      expect(note?.stem).toBe(stem);
      expect(timing[i]!.hops.length).toBeGreaterThan(5);
    });
    // nothing stands before the first note, and everything stands at the end
    const { zooPose } = await import('./zoo');
    expect(timing.every((tm) => zooPose(tm, 0).grow === 0)).toBe(true);
    expect(timing.every((tm) => zooPose(tm, 1000).grow === 1)).toBe(true);
  });

  it('hops an animal for a moment after a note of its instrument, then puts it back on the ground', async () => {
    const { zooSchedule, zooPose, ZOO_HOP_SEC } = await import('./zoo');
    const timing = zooSchedule(items, notes);
    const i = items.findIndex((it) => it.kind === 'lion');
    const hop = timing[i]!.hops[3]!;
    expect(zooPose(timing[i]!, hop + ZOO_HOP_SEC / 2).lift).toBeGreaterThan(0.03);
    expect(zooPose(timing[i]!, hop + ZOO_HOP_SEC + 0.01).lift).toBe(0);
  });
});
