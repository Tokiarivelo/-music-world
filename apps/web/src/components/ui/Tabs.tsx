'use client';

import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { FOCUS_RING } from './ui.consts';

export interface TabOption<V extends string> {
  value: V;
  /** Already translated text. */
  label: string;
  /** Decorative icon above the label (`pages` variant). */
  icon?: ReactNode;
}

interface TabsProps<V extends string> {
  tabs: readonly TabOption<V>[];
  value: V;
  onChange: (value: V) => void;
  /** Accessible name of the tab list (already translated). */
  label: string;
  /** Prefix of the ids: tab `${idBase}-tab-<value>` controls panel `${idBase}-panel-<value>` (rendered by the caller). */
  idBase: string;
  /** `underline` (panels) or `pages` (DaVinci Resolve page bar: icon over a 12 px label). */
  variant?: 'underline' | 'pages';
}

export const tabId = (idBase: string, value: string): string => `${idBase}-tab-${value}`;
export const panelId = (idBase: string, value: string): string => `${idBase}-panel-${value}`;

/** Underline tabs (`role=tablist`): arrow keys move and select, Home / End jump, one tab stop. */
export function Tabs<V extends string>({ tabs, value, onChange, label, idBase, variant = 'underline' }: TabsProps<V>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (index: number): void => {
    const at = (index + tabs.length) % tabs.length;
    const next = tabs[at];
    if (!next) return;
    onChange(next.value);
    refs.current[at]?.focus();
  };
  const onKeyDown = (event: KeyboardEvent, index: number): void => {
    if (event.key === 'ArrowRight') move(index + 1);
    else if (event.key === 'ArrowLeft') move(index - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(tabs.length - 1);
    else return;
    event.preventDefault();
  };
  return (
    <div role="tablist" aria-label={label} className="flex border-b border-[var(--mw-border)]">
      {tabs.map((tab, index) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={tabId(idBase, tab.value)}
            aria-selected={active}
            aria-controls={panelId(idBase, tab.value)}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`${FOCUS_RING} -mb-px flex-1 border-b-2 px-2 transition-colors duration-[var(--mw-dur-fast)] ${variant === 'pages' ? 'flex h-14 flex-col items-center justify-center gap-1 text-xs' : 'h-10 text-sm'} ${
              active ? 'border-[var(--mw-primary)] text-[var(--mw-text)]' : 'border-transparent text-[var(--mw-text-muted)] hover:text-[var(--mw-text)]'
            }`}
          >
            {variant === 'pages' && tab.icon}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
