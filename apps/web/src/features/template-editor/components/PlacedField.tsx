'use client';

import { useId } from 'react';
import { CONTROL } from '../consts/ui.consts';

interface PlacedFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange(value: number): void;
}

/** A compact number field of the placed-object inspector. */
export function PlacedField({ label, value, min, max, step, onChange }: PlacedFieldProps) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium">
        {label}
      </label>
      <input id={id} type="number" className={`${CONTROL} w-full`} min={min} max={max} step={step} value={Number(value.toFixed(2))} onChange={(e) => e.target.value !== '' && onChange(e.target.valueAsNumber)} />
    </div>
  );
}
