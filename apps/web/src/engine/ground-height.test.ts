import { describe, expect, it } from 'vitest';
import { bridgeDeckY, type Bridge } from './city';
import { bridgeHalfWidth, groundHeightAt } from './ground-height';
import { walkCamera } from '@/xr/navigation/walk-camera';
import { EYE_HEIGHT_M } from '@/xr/constants';

const bridge: Bridge = { axis: 'x', at: 1, from: -1, to: 1, style: 'stone' };
const city = { bridges: [bridge], streetHalf: 0.15, avenueHalf: 0.15 };

describe('groundHeightAt', () => {
  it('is 0 off the bridges and on a closed cut', () => {
    expect(groundHeightAt(city, 0, 0)).toBe(0);
    expect(groundHeightAt({ ...city, bridges: [{ ...bridge, closed: true }] }, 0, 1)).toBe(0);
  });
  it('follows the deck of a bridge, highest at mid span', () => {
    const mid = groundHeightAt(city, 0, 1);
    expect(mid).toBeCloseTo(bridgeDeckY(bridge, 0), 6);
    expect(mid).toBeGreaterThan(groundHeightAt(city, -0.9, 1));
  });
  it('stops at the edge of the deck', () => {
    const half = bridgeHalfWidth(0.15);
    expect(groundHeightAt(city, 0, 1 + half * 0.9)).toBeGreaterThan(0);
    expect(groundHeightAt(city, 0, 1 + half * 1.1)).toBe(0);
  });
});

describe('groundHeightAt on unbuilt bridges', () => {
  const two = { ...city, bridges: [bridge, { ...bridge, at: 3 }] };
  it('ignores a bridge the music has not laid yet', () => {
    expect(groundHeightAt(two, 0, 1, 0)).toBe(0);
    expect(groundHeightAt(two, 0, 1, 0.5)).toBeGreaterThan(0);
    expect(groundHeightAt(two, 0, 3, 0.5)).toBe(0);
    expect(groundHeightAt(two, 0, 3, 1)).toBeGreaterThan(0);
  });
});

describe('walkCamera lift', () => {
  it('raises the eye and the look point together', () => {
    const cam = walkCamera({ x: 0, z: 0, yaw: 0, pitch: 0 }, 0.3);
    expect(cam.eye.y).toBeCloseTo(0.3 + EYE_HEIGHT_M, 6);
    expect(cam.at.y).toBeCloseTo(0.3 + EYE_HEIGHT_M, 6);
  });
});

describe('keep plinth', () => {
  it('lifts the walker on the steps of a keep and not outside it', async () => {
    const { keepPlinthHeight, KEEP_PLINTH_STEPS } = await import('./city');
    expect(keepPlinthHeight(0, 0)).toBe(0);
    expect(keepPlinthHeight(2, 2.1)).toBe(0);
    expect(keepPlinthHeight(2, 0)).toBe(KEEP_PLINTH_STEPS[2]![1]);
    expect(keepPlinthHeight(2, 1.9)).toBe(KEEP_PLINTH_STEPS[0]![1]);
    expect(groundHeightAt({ bridges: [], streetHalf: 0.2, avenueHalf: 0.2, keep: 2 }, 0.5, 0.5)).toBeGreaterThan(0);
  });
});
