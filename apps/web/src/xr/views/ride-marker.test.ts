import { describe, expect, it } from 'vitest';
import { RideMarker } from './ride-marker';

describe('RideMarker (V01 halo)', () => {
  it('is hidden without a vehicle, follows it, scales with its size and is a pure function of the time', () => {
    const m = new RideMarker();
    expect(m.object.visible).toBe(false);
    m.update({ x: 1, y: 2, z: 3 }, 0.1, 5);
    expect(m.object.visible).toBe(true);
    const ring = m.object.children[0]!;
    const arrow = m.object.children[1]!;
    expect(ring.position.toArray()).toEqual([1, 2, 3]);
    expect(arrow.position.y).toBeGreaterThan(2);
    const small = ring.scale.x;
    m.update({ x: 1, y: 2, z: 3 }, 0.2, 5);
    expect(ring.scale.x).toBeCloseTo(small * 2, 9);
    m.update({ x: 1, y: 2, z: 3 }, 0.1, 5);
    expect(ring.scale.x).toBe(small); // same time, same picture
    m.update(null, 0, 5);
    expect(m.object.visible).toBe(false);
    m.dispose();
  });
});
