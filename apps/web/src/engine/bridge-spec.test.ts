import { describe, expect, it } from 'vitest';
import { bridgeSpecOf, buildCity, STREET_HALF } from './city';

describe('bridge proportions', () => {
  it('keep the plain model on a town street and grow smoothly with the street scale', () => {
    const town = bridgeSpecOf(STREET_HALF);
    expect([town.towerAlong, town.towerAcross, town.towerUp, town.pylonUp, town.pylonWide]).toEqual([1, 1, 1, 1, 1]);
    expect(town.gateUp).toBeLessThan(1); // a gate tower on a town bridge is smaller than modelled
    expect(bridgeSpecOf(STREET_HALF * 6).gateUp).toBe(1);
    const mid = bridgeSpecOf(STREET_HALF * 3.5);
    const big = bridgeSpecOf(STREET_HALF * 6);
    expect(mid.towerUp).toBeGreaterThan(town.towerUp);
    expect(big.towerUp).toBeGreaterThan(mid.towerUp);
    expect(bridgeSpecOf(STREET_HALF * 20).towerUp).toBe(big.towerUp); // capped
  });

  it('lets a template override any value', () => {
    expect(bridgeSpecOf(STREET_HALF, { towerUp: 2 }).towerUp).toBe(2);
  });

  it('is carried by the city, and a ringed town reaches past its plate to the far bank', () => {
    const town = buildCity(3, 84, false, 2);
    expect(town.bridgeSpec.towerUp).toBe(1);
    expect(town.reach).toBeGreaterThanOrEqual(town.half);
    const river = town.river!;
    expect(town.reach).toBeGreaterThan(river.radius + river.halfWidth);
  });
});
