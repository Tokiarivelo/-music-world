import { bridgeSpecOf, DEFAULT_RAIL, SIDEWALK, STREET_HALF, TOWN_BLOCK_PITCH, URBAN_NORM, type BridgeSpec } from '@/engine/city';
import type { Template } from '@/templates/generated';
import { pruneParams, type ParamDef, type ParamValues } from './param-schema';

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

type Generators = NonNullable<Template['generators']>;
export type GeneratorGroup = Exclude<keyof Generators, 'plan'>;

const LAND_BOUNDS = {
  river: [0.5, 10, 0.1],
  riverOuter: [0.9, 1.6, 0.01],
  mountainR: [0.5, 4, 0.1],
  mountainH: [0.2, 8, 0.1],
  mountainPush: [0.8, 2, 0.05],
} as const;

/** River and mountain controls; defaults are the engine's (`LandNorm`) for this template. */
export function landParamDefs(templateId: string): ParamDef[] {
  const land = URBAN_NORM[templateId]?.land;
  const base: Record<string, number> = { river: 1, riverOuter: 1, mountainR: 1, mountainH: 1, mountainPush: 1, ...land };
  return (Object.keys(LAND_BOUNDS) as (keyof typeof LAND_BOUNDS)[]).map((name) => {
    const [min, max, step] = LAND_BOUNDS[name];
    return { name, label: name, type: 'number', min, max, step, default: base[name] ?? 1 };
  });
}

const ROAD_BOUNDS = { pitch: [1, 20, 0.1], streetHalf: [0.05, 2, 0.01], sidewalk: [0.02, 1, 0.01] } as const;
const RAIL_BOUNDS = { gauge: [0.015, 0.05, 0.005], tieSpacing: [0.02, 0.2, 0.005] } as const;

/** Street scale controls (street axes distance, asphalt half width, sidewalk); defaults of this template's norm or of a town. */
export function roadParamDefs(templateId: string): ParamDef[] {
  const norm = URBAN_NORM[templateId];
  const base: Record<string, number> = { pitch: norm?.pitch ?? TOWN_BLOCK_PITCH, streetHalf: norm?.streetHalf ?? STREET_HALF, sidewalk: norm?.sidewalk ?? SIDEWALK };
  return (Object.keys(ROAD_BOUNDS) as (keyof typeof ROAD_BOUNDS)[]).map((name) => {
    const [min, max, step] = ROAD_BOUNDS[name];
    return { name, label: name, type: 'number', min, max, step, default: base[name] ?? min };
  });
}

/** Metro track controls: rail gauge and sleeper spacing. */
export function railParamDefs(): ParamDef[] {
  return (Object.keys(RAIL_BOUNDS) as (keyof typeof RAIL_BOUNDS)[]).map((name) => {
    const [min, max, step] = RAIL_BOUNDS[name];
    return { name, label: name, type: 'number', min, max, step, default: DEFAULT_RAIL[name] };
  });
}

/** `generators` of the template with one group replaced by the changed values (all keys present, unset ones null); null when nothing is set. */
export function withGeneratorValues(current: Template['generators'], group: GeneratorGroup, defs: readonly ParamDef[], values: ParamValues): Template['generators'] {
  const set = pruneParams(defs, values);
  const full = Object.fromEntries(defs.map((d) => [d.name, set[d.name] ?? null]));
  const next = { bridge: current?.bridge ?? null, land: current?.land ?? null, roads: current?.roads ?? null, rail: current?.rail ?? null, plan: current?.plan ?? null, [group]: Object.keys(set).length ? full : null } as Generators;
  return Object.values(next).some(Boolean) ? next : null;
}

/** `generators` with the base plan set (`ring` or none clears it); null when nothing is set. */
export function withPlan(current: Template['generators'], plan: Generators['plan']): Template['generators'] {
  const next = { bridge: current?.bridge ?? null, land: current?.land ?? null, roads: current?.roads ?? null, rail: current?.rail ?? null, plan: plan && plan !== 'ring' ? plan : null } as Generators;
  return Object.values(next).some(Boolean) ? next : null;
}
