'use client';

import { useId } from 'react';
import { CONTROL, FOCUS } from '../consts/ui.consts';
import { resolveParams, setParam, type ParamDef, type ParamValues } from '../lib/param-schema';
import { Section } from './fields/Section';

export interface ParamControlsProps {
  title: string;
  defs: readonly ParamDef[];
  values: ParamValues;
  resetLabel: string;
  onChange(values: ParamValues): void;
}

/** One slider per parameter of a generator, drawn from its `ParamDef`s. */
export function ParamControls({ title, defs, values, resetLabel, onChange }: ParamControlsProps) {
  const id = useId();
  const current = resolveParams(defs, values);
  return (
    <Section title={title}>
      {defs.map((def) => {
        const value = current[def.name] ?? def.default;
        return (
        <div key={def.name} className="flex flex-col gap-1">
          <label htmlFor={`${id}-${def.name}`} className="text-xs opacity-80">
            {def.label}: {def.type === 'integer' ? value : value.toFixed(2)}{def.unit ? ` ${def.unit}` : ''}
          </label>
          <input
            id={`${id}-${def.name}`}
            type="range"
            min={def.min}
            max={def.max}
            step={def.step}
            value={value}
            className={CONTROL}
            onChange={(e) => onChange(setParam(defs, values, def.name, Number(e.target.value)))}
          />
        </div>
        );
      })}
      <button type="button" className={`self-start rounded-full border border-white/30 px-3 py-1 text-sm hover:bg-white/10 ${FOCUS}`} disabled={Object.keys(values).length === 0} onClick={() => onChange({})}>
        {resetLabel}
      </button>
    </Section>
  );
}
