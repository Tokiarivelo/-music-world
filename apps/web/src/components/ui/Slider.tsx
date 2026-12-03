import type { InputHTMLAttributes } from 'react';
import { FOCUS_RING } from './ui.consts';

export interface SliderProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange' | 'value' | 'aria-label'> {
  /** Accessible name (already translated). */
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange(value: number): void;
  /** Spoken value ("1 minute 5 seconds of 3 minutes", "40 %"). */
  valueText?: string;
}

/** Range input with the theme's accent (seek, volume): native keyboard support, visible focus. */
export function Slider({ label, value, min, max, step = 0.01, onChange, valueText, className = '', ...rest }: SliderProps) {
  return (
    <input
      {...rest}
      type="range"
      aria-label={label}
      aria-valuetext={valueText}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className={`h-6 cursor-pointer accent-[var(--mw-primary)] ${FOCUS_RING} ${className}`}
    />
  );
}
