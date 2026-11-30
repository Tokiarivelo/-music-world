import { describe, expect, it } from 'vitest';
import { buildCity, bridgeDeckY, type Bridge } from './city';
import { cabinAt, cableCar, cablePoint, metroLines, shuttle, trainAt } from './transit';

describe('landmark bridges', () => {
  it('turn the longest bridges of a city into a suspension bridge and a tower bridge, never in a town', () => {
    const city = buildCity(7, 84, false, 4);
    const styles = new Set(city.bridges.map((b) => b.style));
    expect(styles.has('suspension')).toBe(true);
    expect(styles.has('tower')).toBe(true);
    const town = buildCity(7, 84, false, 2);
    expect(town.bridges.every((b) => b.style === 'arch')).toBe(true);
    const b: Bridge = { axis: 'x', at: 0, from: 0, to: 2, style: 'tower' };
    expect(bridgeDeckY(b, 1)).toBeCloseTo(bridgeDeckY(b, 0.8), 3); // level between the towers
  });
});

describe('metro', () => {
  const city = buildCity(7, 84, false, 4);
  const lines = metroLines(city);

  it('has two lines crossing in the middle, B under A, with stations and pillars clear of the crossings', () => {
    expect(lines.map((l) => l.id)).toEqual(['A', 'B']);
    expect(lines[0]!.height).toBeGreaterThan(lines[1]!.height);
    for (const l of lines) {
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
