import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'primary' | 'secondary' | 'danger';

const TONE: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--mw-surface-2)] text-[var(--mw-text)]',
  primary: 'bg-[var(--mw-primary)]/25 text-[var(--mw-text)]',
  secondary: 'bg-[var(--mw-secondary)]/25 text-[var(--mw-text)]',
  danger: 'bg-[var(--mw-danger)]/25 text-[var(--mw-text)]',
};

/** Small status or category pill (key, BPM, "AI", "featured"). */
export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ${TONE[tone]}`}>{children}</span>;
}
