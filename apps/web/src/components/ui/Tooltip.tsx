'use client';

import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';

/** Delay before a tooltip shows on hover (design system § Components); on keyboard focus it shows at once. */
export const TOOLTIP_DELAY_MS = 400;

interface TooltipProps {
  /** Already translated text. */
  text: string;
  /** Where the bubble goes. */
  side?: 'right' | 'top';
  /** Off: the child renders alone (e.g. when its label is already visible). */
  enabled?: boolean;
  /** Extra classes of the bubble (e.g. `xl:hidden` where the label is visible). */
  bubbleClassName?: string;
  /** Classes of the wrapper (e.g. `w-full` in a vertical list). */
  className?: string;
  children: ReactElement | ReactNode;
}

/**
 * A short label next to a control, after a hover delay or on keyboard focus, described by `aria-describedby`.
 * The control keeps its own accessible name; `Esc` hides the bubble.
 */
export function Tooltip({ text, side = 'right', enabled = true, bubbleClassName = '', className = '', children }: TooltipProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!enabled) return <>{children}</>;
  const show = (now: boolean): void => {
    clearTimeout(timer.current);
    if (now) setShown(true);
    else timer.current = setTimeout(() => setShown(true), TOOLTIP_DELAY_MS);
  };
  const hide = (): void => {
    clearTimeout(timer.current);
    setShown(false);
  };
  return (
    <span
      className={`relative inline-flex ${className}`}
      aria-describedby={shown ? id : undefined}
      onPointerEnter={() => show(false)}
      onPointerLeave={hide}
      onFocus={(e) => show(e.target instanceof HTMLElement && e.target.matches(':focus-visible'))}
      onBlur={hide}
      onKeyDown={(e) => e.key === 'Escape' && hide()}
    >
      {children}
      {shown && (
        <span
          id={id}
          role="tooltip"
          className={`pointer-events-none absolute z-[var(--mw-z-menu)] whitespace-nowrap rounded-full border border-[var(--mw-border)] bg-[var(--mw-surface)] px-3 py-1 text-xs shadow-[var(--mw-shadow-1)] ${
            side === 'right' ? 'left-full top-1/2 ml-2 -translate-y-1/2' : 'bottom-full left-1/2 mb-2 -translate-x-1/2'
          } ${bubbleClassName}`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
