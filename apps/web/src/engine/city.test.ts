import { describe, expect, it } from 'vitest';
import type { Lot } from './city';
import { beatPosition, buildCity, cityFront, inLake, lampSpots, rankedSpot, SIGNAL_CYCLE, signalColor, STREET_HALF } from './city';
import { TOWN_CELLS } from './town';
import { buildRoads, nearestRoad, ROAD_HALF_WIDTH } from './roads';

describe('city plan', () => {
  const city = buildCity(7, 14);

  it('is deterministic and covers the whole plate', () => {
    expect(buildCity(7, 14)).toBe(city);
    expect(city.lots.length).toBeGreaterThan(30);
    expect(city.gardens.length).toBeGreaterThan(30);
    const xs = city.lots.map((l) => l.x);
    expect(Math.min(...xs)).toBeLessThan(-city.half * 0.6);
    expect(Math.max(...xs)).toBeGreaterThan(city.half * 0.6);
    expect(new Set(city.lots.map((l) => l.variant)).size).toBeGreaterThanOrEqual(4);
  });

  it('keeps lots off the boulevards and out of the lakes', () => {
    const roads = buildRoads(7, 14);
    for (const lot of city.lots) {
      expect(nearestRoad(roads, lot.x, lot.z).dist).toBeGreaterThan(ROAD_HALF_WIDTH);
      expect(inLake(city, lot.x, lot.z)).toBe(false);
    }
  });

  it('has lakes with bridges, and traffic lights', () => {
    expect(city.lakes.length).toBeGreaterThan(0);
    expect(city.bridges.length).toBeGreaterThan(0);
    expect(city.lights.length).toBeGreaterThan(20);
  });

  it('ranks lots from the centre outwards and spreads items over the ranking', () => {
    const first = Math.hypot(city.lots[0]!.x, city.lots[0]!.z);
    const last = Math.hypot(city.lots.at(-1)!.x, city.lots.at(-1)!.z);
    expect(first).toBeLessThan(last);
    expect(rankedSpot(city.lots, 0, 10)).toBe(city.lots[Math.floor((0.5 * city.lots.length) / 10)]);
    expect(rankedSpot(city.lots, city.lots.length + 3, city.lots.length * 2)).toBe(city.lots[3]);
  });

  it('reveals the town progressively', () => {
    expect(cityFront(city, 0, 100)).toBeLessThan(cityFront(city, 50, 100));
    expect(cityFront(city, 100, 100)).toBeGreaterThanOrEqual(city.maxRadius);
  });

  it('runs the lights like a real crossing: green, yellow, red, never green for both streets', () => {
    const seen = new Set<number>();
    let order = '';
    for (let t = 0; t < SIGNAL_CYCLE; t += 0.25) {
      const a = signalColor(0, t, 0);
      const b = signalColor(1, t, 0);
      expect(a === 2 && b === 2).toBe(false);
      expect(a !== 0 && b !== 0).toBe(false); // while one street may go, the other is red
      seen.add(a);
      if (order.at(-1) !== String(a)) order += a;
    }
    expect(seen).toEqual(new Set([0, 1, 2]));
    expect(order.replace(/^(.*?)$/, '$1')).toMatch(/2.*1.*0/); // green, then yellow, then red
    expect(signalColor(0, 1, 3)).toBe(signalColor(0, 1 + SIGNAL_CYCLE, 3));
    expect(beatPosition([0, 1, 2, 3], 1.5)).toBeCloseTo(1.5);
    expect(beatPosition([], 2)).toBe(4);
  });

  it('gives town lots sufficient clearance from street asphalt', () => {
    const town = buildCity(7, 84, false, TOWN_CELLS);
    expect(town.lots.length).toBeGreaterThan(20);
    // Every lot center in a town is safely set back from the street line,
    // ensuring village buildings remain clear of the sidewalk and asphalt.
    for (const lot of town.lots) {
      const nearestStreetDist = town.streets.reduce((min, s) => Math.min(min, s.axis === 'x' ? Math.abs(lot.z - s.at) : Math.abs(lot.x - s.at)), Infinity);
      expect(nearestStreetDist).toBeGreaterThanOrEqual(0.60);
      expect(nearestStreetDist - STREET_HALF).toBeGreaterThanOrEqual(0.45);
    }
  });

  it('keeps roadside furniture clear of street lamps, traffic lights, and road asphalt', () => {
    const town = buildCity(7, 84, false, TOWN_CELLS);
    const lamps = lampSpots(town);
    expect(town.roadside.length).toBeGreaterThan(20);
    expect(lamps.length).toBeGreaterThan(20);

    // Test across a diverse sample of roadside spots spread over the town
    const sampled = town.roadside.filter((_, i) => i % 10 === 0);
    for (const spot of sampled) {
      // Must not collide with or crush any street lamp (at least 0.28 plate metres / 2.8m in world)
      const nearestLampDist = lamps.reduce((min, l) => Math.min(min, Math.hypot(l.x - spot.x, l.z - spot.z)), Infinity);
      expect(nearestLampDist).toBeGreaterThanOrEqual(0.28);
      // Must not collide with traffic lights at crossings (at least 0.35 plate metres)
      const nearestLightDist = town.lights.reduce((min, l) => Math.min(min, Math.hypot(l.x - spot.x, l.z - spot.z)), Infinity);
      expect(nearestLightDist).toBeGreaterThanOrEqual(0.35);
      // Must sit safely on the sidewalk, clear of the asphalt lane
      const nearestStreetDist = town.streets.reduce((min, s) => Math.min(min, s.axis === 'x' ? Math.abs(spot.z - s.at) : Math.abs(spot.x - s.at)), Infinity);
      expect(nearestStreetDist).toBeGreaterThan(STREET_HALF + 0.05);
    }
  });
});

describe('town lots do not collide', () => {
  it('keeps the used lots apart by more than the widest house, and clear of the street', async () => {
    const { TOWN_MAX_FOOTPRINT } = await import('./town');
    const { townPool } = await import('./city');
    const wide = TOWN_MAX_FOOTPRINT.building * 1.06; // the widest house, turned a little
    const town = buildCity(7, 84, false, TOWN_CELLS);
    const lots = townPool(town, 'building');
    let closest = Infinity;
    let nearStreet = Infinity;
    lots.forEach((a, i) => {
      for (let k = i + 1; k < lots.length; k += 1) closest = Math.min(closest, Math.max(Math.abs(a.x - lots[k]!.x), Math.abs(a.z - lots[k]!.z)));
      nearStreet = Math.min(nearStreet, ...town.streets.map((s) => (s.axis === 'x' ? Math.abs(a.z - s.at) : Math.abs(a.x - s.at))));
    });
    expect(closest).toBeGreaterThanOrEqual(wide);
    expect(nearStreet - STREET_HALF).toBeGreaterThanOrEqual(TOWN_MAX_FOOTPRINT.building / 2 + 0.05);
  });
});

describe('plot fences', () => {
  it('fence the whole plot with a gate on the street side, and stay inside the cell', async () => {
    const { lotFence, fencedLots, townPool, MAX_FENCED_PLOTS } = await import('./city');
    const town = buildCity(7, 84, false, TOWN_CELLS);
    const pool = townPool(town, 'building') as unknown as Lot[];
    const fenced = fencedLots(town);
    expect(fenced.size).toBeGreaterThan(5);
    expect(fenced.size).toBeLessThanOrEqual(MAX_FENCED_PLOTS);
    for (const i of fenced) {
      const lot = pool[i]!;
      const segs = lotFence(lot);
      expect(segs.filter((s) => s.gate)).toHaveLength(1);
      for (const s of segs) {
        expect(s.x).toBeGreaterThanOrEqual(lot.plot!.x0);
        expect(s.x).toBeLessThanOrEqual(lot.plot!.x1);
        expect(s.z).toBeGreaterThanOrEqual(lot.plot!.z0);
        expect(s.z).toBeLessThanOrEqual(lot.plot!.z1);
      }
      // the house sits inside the fence line
      expect(Math.abs(lot.x - (lot.plot!.x0 + lot.plot!.x1) / 2)).toBeLessThan(0.1);
    }
  });
});

describe('town parks', () => {
  it('hold a single monument, in the middle, with no garden piece on top of it', () => {
    for (const seed of [3, 7, 21]) {
      const town = buildCity(seed, 84, false, TOWN_CELLS);
      const parks = town.blocks.filter((b) => b.park);
      for (const b of parks) {
        const mx = (b.x0 + b.x1) / 2;
        const mz = (b.z0 + b.z1) / 2;
        const inBlock = (p: { x: number; z: number }): boolean => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1;
        expect(town.monuments.filter(inBlock).length).toBeLessThanOrEqual(1);
        for (const g of town.gardens.filter(inBlock)) expect(Math.hypot(g.x - mx, g.z - mz)).toBeGreaterThanOrEqual(0.5);
      }
    }
  });
});

describe('bridges are arches', () => {
  it('rise from the banks to the middle and fall back', async () => {
    const { bridgeDeckY, BRIDGE_END_Y, BRIDGE_RISE, BRIDGE_VSCALE } = await import('./city');
    const bridge = { from: 1, to: 2 };
    expect(bridgeDeckY(bridge, 1)).toBeCloseTo(BRIDGE_END_Y, 6);
    expect(bridgeDeckY(bridge, 2)).toBeCloseTo(BRIDGE_END_Y, 6);
    expect(bridgeDeckY(bridge, 1.5)).toBeCloseTo(BRIDGE_END_Y + BRIDGE_RISE * BRIDGE_VSCALE, 6);
    expect(bridgeDeckY(bridge, 1.25)).toBeGreaterThan(bridgeDeckY(bridge, 1.1));
    expect(bridgeDeckY(bridge, 1.25)).toBeCloseTo(bridgeDeckY(bridge, 1.75), 6);
  });
});
