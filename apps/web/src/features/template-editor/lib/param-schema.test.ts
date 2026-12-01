import { describe, expect, it } from 'vitest';
import { clampParam, pruneParams, resolveParams, setParam, type ParamDef } from './param-schema';

const WIDTH: ParamDef = { name: 'width', label: 'Width', type: 'number', min: 1, max: 10, step: 0.5, default: 4 };
const LANES: ParamDef = { name: 'lanes', label: 'Lanes', type: 'integer', min: 1, max: 6, step: 1, default: 2 };
const DEFS: ParamDef[] = [WIDTH, LANES];

describe('param-schema', () => {
  it('clamps to the bounds and rounds integers', () => {
    expect(clampParam(WIDTH, 99)).toBe(10);
    expect(clampParam(WIDTH, -3)).toBe(1);
    expect(clampParam(LANES, 3.6)).toBe(4);
  });
  it('gives the default for a missing or invalid value', () => {
    expect(clampParam(WIDTH, undefined)).toBe(4);
    expect(clampParam(WIDTH, Number.NaN)).toBe(4);
    expect(resolveParams(DEFS, { lanes: 5 })).toEqual({ width: 4, lanes: 5 });
  });
  it('stores only what differs from the default', () => {
    const a = setParam(DEFS, {}, 'width', 6);
    expect(a).toEqual({ width: 6 });
    expect(setParam(DEFS, a, 'width', 4)).toEqual({});
    expect(setParam(DEFS, a, 'unknown', 1)).toBe(a);
  });
  it('prunes unknown and default values', () => {
    expect(pruneParams(DEFS, { width: 4, lanes: 99, other: 1 })).toEqual({ lanes: 6 });
  });
});

describe('generator-params', () => {
  it('writes one group without losing the other and drops an all-default group', async () => {
    const { bridgeParamDefs, landParamDefs, withGeneratorValues } = await import('./generator-params');
    const land = landParamDefs('x');
    const a = withGeneratorValues(null, 'land', land, { river: 3 });
    expect(a?.land?.river).toBe(3);
    expect(a?.land?.mountainH).toBeNull();
    const b = withGeneratorValues(a, 'bridge', bridgeParamDefs('x'), { towerUp: 4 });
    expect(b?.land?.river).toBe(3);
    expect(b?.bridge?.towerUp).toBe(4);
    expect(withGeneratorValues(b, 'land', land, {})?.land).toBeNull();
    expect(withGeneratorValues(withGeneratorValues(a, 'land', land, {}), 'bridge', bridgeParamDefs('x'), {})).toBeNull();
  });
});
