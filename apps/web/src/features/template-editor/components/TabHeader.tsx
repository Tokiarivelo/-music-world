import type { ReactNode } from 'react';

interface TabHeaderProps {
  title: string;
  /** What this tab does, in one or two sentences. */
  description: string;
  /** A control that belongs to the whole page (a count, a quick action). */
  actions?: ReactNode;
}

/** Top of every page of the editor: what it is for, before the groups of fields. */
export function TabHeader({ title, description, actions }: TabHeaderProps) {
  return (
    <header className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {actions}
      </div>
      <p className="text-xs leading-snug text-[var(--mw-text-muted)]">{description}</p>
    </header>
  );
}
