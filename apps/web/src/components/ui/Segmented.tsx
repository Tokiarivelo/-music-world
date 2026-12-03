'use client';

import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { FOCUS_RING } from './ui.consts';

export interface SegmentedOption<V extends string> {
  value: V;
  /** Already translated text. */
  label: string;
  /** Optional visual before the label (icon, colour swatch); decorative. */
  leading?: ReactNode;
}

interface SegmentedProps<V extends string> {
  options: readonly SegmentedOption<V>[];
  value: V;
  onChange: (value: V) => void;
  /** Accessible name of the group (already translated). */
  label: string;
  /** Classes of each option's text, e.g. `sr-only sm:not-sr-only` to show only the leading visual on phones. */
  optionLabelClassName?: string;
}

/** Single-choice control (view mode, list/grid, theme): `radiogroup` with arrow-key navigation and a roving tab stop. */
export function Segmented<V extends string>({ options, value, onChange, label, optionLabelClassName }: SegmentedProps<V>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (from: number, step: number): void => {
    const next = (from + step + options.length) % options.length;
    const option = options[next];
    if (!option) return;
    onChange(option.value);
    refs.current[next]?.focus();
  };
  const onKeyDown = (event: KeyboardEvent, index: number): void => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') move(index, 1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') move(index, -1);
    else return;
    event.preventDefault();
  };
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex gap-1 rounded-full border border-[var(--mw-border)] bg-[var(--mw-surface)] p-1">
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`inline-flex h-8 items-center gap-2 rounded-full px-2.5 text-sm sm:px-3 transition-colors duration-[var(--mw-dur-fast)] ${
              selected ? 'bg-[var(--mw-primary)] text-[var(--mw-on-primary)]' : 'hover:bg-[var(--mw-surface-2)]'
            } ${FOCUS_RING}`}
          >
            {option.leading}
            <span className={optionLabelClassName}>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
