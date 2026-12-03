import type { ReactNode } from 'react';

interface PanelProps {
  /** Accessible name of the region (already translated). */
  label: string;
  /** Header content (title, tabs); optional. */
  header?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Opaque docked panel for dense tools (design system § Components): `--mw-surface`, border, header slot. */
export function Panel({ label, header, children, className = '' }: PanelProps) {
  return (
    <section
      aria-label={label}
      className={`flex min-h-0 flex-col overflow-hidden rounded-[var(--mw-r-md)] border border-[var(--mw-border)] bg-[var(--mw-surface)] ${className}`}
    >
      {header}
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </section>
  );
}
