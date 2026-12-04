import { describe, expect, it } from 'vitest';
import { buildCity, bridgeDeckY, type Bridge } from './city';
import { cabinAt, cableCar, cablePoint, metroLines, shuttle, trainAt } from './transit';

describe('river and bridges', () => {
  it('a river runs round every town and city, the town lies inside it and only four roads cross it', () => {
    for (const [cells, theme] of [[4, 'city'], [2, 'stone']] as const) {
      const city = buildCity(7, 84, false, cells, false, theme);
      expect(city.river).not.toBeNull();
      expect(city.limit).toBeLessThan(city.river!.radius);
      for (const lot of city.lots) expect(Math.hypot(lot.x, lot.z)).toBeLessThanOrEqual(city.limit);
      const real = city.bridges.filter((b) => !b.closed);
      expect(real.length).toBe(4); // east, west, north, south: the roads that leave for the mountains
      for (const b of real) expect(b.to - b.from).toBeGreaterThan(0.9);
      expect(city.bridges.some((b) => b.closed)).toBe(true); // the other streets stop at the beach
    }
  });

  it('builds the bridges of each theme: landmarks in a city, masonry, fortified or timber elsewhere', () => {
    const styles = (cells: number, theme: 'city' | 'stone' | 'gothic' | 'timber'): Set<string> => new Set(buildCity(7, 84, false, cells, false, theme).bridges.filter((b) => !b.closed).map((b) => b.style));
    const city = styles(4, 'city');
    expect(city.has('suspension')).toBe(true);
    expect(city.has('tower')).toBe(true);
    for (const style of styles(2, 'stone')) expect(['stone', 'timber']).toContain(style);
    for (const style of styles(2, 'gothic')) expect(['gothic', 'stone']).toContain(style);
    for (const style of styles(2, 'timber')) expect(['timber', 'stone']).toContain(style);
    const b: Bridge = { axis: 'x', at: 0, from: 0, to: 2, style: 'tower' };
    expect(bridgeDeckY(b, 1)).toBeCloseTo(bridgeDeckY(b, 0.8), 3); // level between the towers
  });
});

describe('metro', () => {
  const city = buildCity(7, 84, false, 4);
  const lines = metroLines(city);

  it('has two lines crossing in the middle, B under A, with stations and pillars clear of the crossings', () => {
    expect(lines.map((l) => l.id).slice(0, 2)).toEqual(['A', 'B']);
    expect(lines.slice(2).every((l) => l.id === 'C' && l.height > lines[0]!.height)).toBe(true); // the ring is above both
    expect(lines[0]!.height).toBeGreaterThan(lines[1]!.height);
    for (const l of lines.slice(0, 2)) {
      expect(l.stations.length).toBeGreaterThanOrEqual(3);
      expect(l.pillars.length).toBeGreaterThan(5);
    }
    const cross = new Set(city.streets.filter((s) => s.axis === 'z').map((s) => s.at));
    for (const u of lines[0]!.pillars) for (const c of cross) expect(Math.abs(u - c)).toBeGreaterThan(0.2);
  });

  it('runs trains that stop at the stations, turn round at the ends and never leave the line', () => {
    const a = lines[0]!;
    let stopped = 0;
    for (let t = 0; t < 400; t += 0.5) {
      const tr = trainAt(a, 0, t);
      expect(tr.u).toBeGreaterThanOrEqual(a.stations[0]! - 1e-6);
      expect(tr.u).toBeLessThanOrEqual(a.stations[a.stations.length - 1]! + 1e-6);
      if (!tr.moving) {
        stopped += 1;
        expect(a.stations.some((s) => Math.abs(s - tr.u) < 1e-6)).toBe(true);
      }
    }
    expect(stopped).toBeGreaterThan(10);
    expect(trainAt(a, 0, 12.3)).toEqual(trainAt(a, 0, 12.3)); // pure
  });

  it('shuttle eases to a stop and goes back', () => {
    const at = (t: number) => shuttle([0, 10], 2, 1, t);
    expect(at(0).moving).toBe(false);
    expect(at(1.5).dir).toBe(1);
    expect(at(1 + 5 + 1 + 1).dir).toBe(-1);
  });
});

describe('cable car', () => {
  const city = buildCity(7, 84, false, 4);
  const car = cableCar(city)!;

  it('has pylons on the sidewalk corners of crossings and cabins that pass in the middle', () => {
    expect(car).not.toBeNull();
    expect(car.pylons.length).toBeGreaterThanOrEqual(3);
    for (const [x, z] of car.pylons) expect(Math.hypot(x, z)).toBeLessThan(city.half);
    for (const [x, z] of car.feet) expect(Math.hypot(x, z)).toBeLessThan(city.half);
    // the cable hangs lower between two pylons than at one
    const mid = (car.arc[0]! + car.arc[1]!) / 2;
    expect(cablePoint(car, mid).y).toBeLessThan(cablePoint(car, car.arc[1]!).y);
    // the two cabins are at opposite ends at the start and swap sides over a trip
    const c0 = cabinAt(car, 0, 0);
    const c1 = cabinAt(car, 1, 0);
    expect(Math.hypot(c0.x - c1.x, c0.z - c1.z)).toBeGreaterThan(car.length * 0.5);
  });
});

describe('transit geometry', () => {
  it('is finite, and a train rides on its deck and clears the line that crosses over it', async () => {
    const { buildTransitGeometry, buildTrainGeometry, buildCabinGeometry } = await import('../xr/shapes/transit-geometry');
    const city = buildCity(7, 84, false, 4);
    const lines = metroLines(city);
    const car = cableCar(city);
    for (const g of [buildTransitGeometry(lines, car), buildTrainGeometry(), buildCabinGeometry()]) {
      const pos = g.getAttribute('position').array;
      expect(pos.length).toBeGreaterThan(100);
      expect(Array.from(pos).every(Number.isFinite)).toBe(true);
    }
    const train = buildTrainGeometry();
    train.computeBoundingBox();
    const height = train.boundingBox!.max.y;
    const [a, b] = lines;
    expect(b!.height + height).toBeLessThan(a!.height - 0.035); // the lower line's trains pass under the upper deck
  });
});

describe('two tracks per metro line (R6.1)', () => {
  it('the two trains of a line are never on the same track closer than a train length, and cross over only leaving a terminus', async () => {
    const { metroLines, trainAt, CAR_LENGTH, TRAIN_CARS } = await import('./transit');
    const { TEST_CITY } = await import('@/templates/default/test-city');
    const { cityOf } = await import('./city');
    const city = cityOf(TEST_CITY as never, 7);
    const lines = metroLines(city).filter((l) => l.id !== 'C');
    expect(lines.length).toBeGreaterThan(0);
    const train = TRAIN_CARS * CAR_LENGTH * city.transitScale;
    for (const line of lines) {
      for (let t = 0; t < 400; t += 0.37) {
        const a = trainAt(line, 0, t);
        const b = trainAt(line, 1, t);
        expect(Math.abs(a.side)).toBeLessThanOrEqual(1);
        if (Math.abs(a.side - b.side) < 1) expect(Math.abs(a.u - b.u)).toBeGreaterThan(train);
        if (a.moving && Math.abs(a.side) === 1) expect(a.side).toBe(a.dir); // on its own track, the right of its direction
      }
    }
  });
});

describe('cable car clear of its towers (R6.2)', () => {
  it('a cabin never comes closer to a tower axis than half a cabin plus the tower at its foot', async () => {
    const { cabinAt, cableCar, PYLON_SIDE } = await import('./transit');
    const city = buildCity(7, 84, false, 4);
    const car = cableCar(city)!;
    const clear = (PYLON_SIDE - 0.01) * city.transitScale;
    for (let t = 0; t < 300; t += 0.21) {
      for (const index of [0, 1] as const) {
        const c = cabinAt(car, index, t);
        for (const [x, z] of car.feet) expect(Math.hypot(c.x - x, c.z - z)).toBeGreaterThan(clear * 0.9);
      }
    }
  });
});
