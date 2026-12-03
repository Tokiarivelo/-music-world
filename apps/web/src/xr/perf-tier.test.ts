import { describe, expect, it } from 'vitest';
import { isLowEndDevice, TOWN_CAP_HIGH, TOWN_CAP_LOW, townInstanceCap } from './perf-tier';

describe('townInstanceCap', () => {
  it('caps a headset and a small machine', () => {
    expect(townInstanceCap({ userAgent: 'Mozilla OculusBrowser/30 Quest 3' })).toBe(TOWN_CAP_LOW);
    expect(townInstanceCap({ hardwareConcurrency: 4 })).toBe(TOWN_CAP_LOW);
    expect(townInstanceCap({ deviceMemory: 2 })).toBe(TOWN_CAP_LOW);
  });
  it('lets a desktop draw more', () => {
    expect(townInstanceCap({ userAgent: 'Chrome', hardwareConcurrency: 12, deviceMemory: 8 })).toBe(TOWN_CAP_HIGH);
  });
});

describe('isLowEndDevice', () => {
  it('follows the town cap tier', () => {
    expect(isLowEndDevice({ hardwareConcurrency: 2 })).toBe(true);
    expect(isLowEndDevice({ hardwareConcurrency: 12, deviceMemory: 8 })).toBe(false);
  });
});
