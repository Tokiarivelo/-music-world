import type { ReactNode } from 'react';

/** A key of a shortcut, as on a keyboard (`Space`, `Shift`, `←`). */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-6 items-center justify-center rounded-[var(--mw-r-sm)] border border-[var(--mw-border-strong)] bg-[var(--mw-surface-2)] px-1.5 py-0.5 font-mono text-xs">
      {children}
    </kbd>
  );
}
