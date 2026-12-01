import { bridgeSpecOf, STREET_HALF, URBAN_NORM, type BridgeSpec } from '@/engine/city';
import type { ParamDef } from './param-schema';

/** Bounds of the bridge proportions; they equal the pydantic `BridgeParams` bounds. */
const BRIDGE_BOUNDS: Readonly<Record<keyof BridgeSpec, readonly [number, number, number]>> = {
  towerAlong: [0.5, 8, 0.1],
  towerAcross: [0.5, 6, 0.1],
  towerUp: [0.5, 6, 0.1],
  pylonUp: [0.5, 4, 0.1],
  pylonWide: [0.5, 4, 0.1],
  truss: [0.01, 0.5, 0.01],
  gateAlong: [0.3, 2, 0.05],
  gateUp: [0.3, 2, 0.05],
};

/** The bridge controls of a template; the defaults are what the engine draws without an override (street scale of the template). */
export function bridgeParamDefs(templateId: string): ParamDef[] {
  const norm = URBAN_NORM[templateId];
  const spec = bridgeSpecOf(norm?.streetHalf ?? STREET_HALF, norm?.bridge);
  return (Object.keys(BRIDGE_BOUNDS) as (keyof BridgeSpec)[]).map((name) => {
    const [min, max, step] = BRIDGE_BOUNDS[name];
    return { name, label: name, type: 'number', min, max, step, default: Math.round(spec[name] * 1000) / 1000 };
  });
}
