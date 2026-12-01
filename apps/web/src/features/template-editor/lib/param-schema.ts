/**
 * Typed parameters of a generator (bridges, river, roads, rails): one definition per control, so a single renderer
 * (`ParamControls`) draws any generator and the values are always clamped to their bounds.
 */
export interface ParamDef {
  /** Key of the value in the parameter object (`BridgeSpec.towerUp`, ...). */
  readonly name: string;
  /** Text shown next to the control. */
  readonly label: string;
  readonly type: 'number' | 'integer';
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Value used when the template does not set one. */
  readonly default: number;
  readonly unit?: string;
}

export type ParamValues = Readonly<Record<string, number>>;

/** `value` forced into the bounds of `def` (integers rounded, a non-number gives the default). */
export function clampParam(def: ParamDef, value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return def.default;
  const v = def.type === 'integer' ? Math.round(value) : value;
  return Math.min(def.max, Math.max(def.min, v));
}

/** Every parameter with its value: the one in `values` (clamped) or the default. */
export function resolveParams(defs: readonly ParamDef[], values: ParamValues = {}): Record<string, number> {
  const out: Record<string, number> = {};
  for (const def of defs) out[def.name] = clampParam(def, values[def.name]);
  return out;
}

/** Sets one parameter; a value equal to the default is dropped so the template only stores what differs. */
export function setParam(defs: readonly ParamDef[], values: ParamValues, name: string, value: number): ParamValues {
  const def = defs.find((d) => d.name === name);
  if (!def) return values;
  const next = { ...values };
  const v = clampParam(def, value);
  if (v === def.default) delete next[name];
  else next[name] = v;
  return next;
}

/** The values that differ from the defaults, clamped; unknown names are dropped. */
export function pruneParams(defs: readonly ParamDef[], values: ParamValues = {}): ParamValues {
  const out: Record<string, number> = {};
  for (const def of defs) {
    if (!(def.name in values)) continue;
    const v = clampParam(def, values[def.name]);
    if (v !== def.default) out[def.name] = v;
  }
  return out;
}
