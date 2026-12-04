'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FOCUS_RING } from './ui.consts';

interface PopoverProps {
  /** Content of the trigger button (icon, initial, text). */
  trigger: ReactNode;
  /** Accessible name of the trigger and of the panel (already translated). */
  label: string;
  /** The panel; `close` lets an action inside close it. */
  children: (close: () => void) => ReactNode;
  /** Classes of the trigger button. */
  triggerClassName?: string;
  /** `bottom` (under the trigger, top bar) or `top` (above it, transport bar). */
  placement?: 'bottom' | 'top';
}

/**
 * A button that opens a small panel under it (account menu): `Esc` or a click outside closes it and gives the focus
 * back to the button. Not a `role="menu"`: the panel holds switches and links, reached with Tab.
 */
export function Popover({ trigger, label, children, triggerClassName = '', placement = 'bottom' }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (event: PointerEvent): void => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);
  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className={`${FOCUS_RING} ${triggerClassName}`}
      >
        {trigger}
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label={label}
          className={`absolute right-0 z-[var(--mw-z-menu)] w-72 ${placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'} rounded-[var(--mw-r-md)] border border-[var(--mw-border)] bg-[var(--mw-surface)] p-2 shadow-[var(--mw-shadow-2)]`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
