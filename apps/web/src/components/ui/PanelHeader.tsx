import type { ReactNode } from 'react';

interface PanelHeaderProps {
  /** Already translated title. */
  title: string;
  /** Id of the heading, so the panel can be named by it (`aria-labelledby`). */
  id?: string;
  /** One short sentence under the title: what this group does. */
  description?: string;
  /** Right side: a badge, an icon button, a count. */
  actions?: ReactNode;
  /** Heading level (the editor's page title is an `h2`, its groups `h3`). */
  level?: 2 | 3;
}

/** Header of a `Panel` or of a `fieldset` group (a `div`, so it can sit in a `legend`) (design system § Components): 36 px title row, optional helper line, actions on the right. */
export function PanelHeader({ title, id, description, actions, level = 3 }: PanelHeaderProps) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className="flex flex-col gap-0.5 border-b border-[var(--mw-border)] px-3 py-2">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <Heading id={id} className="truncate text-sm font-semibold">
          {title}
        </Heading>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      {description && <p className="text-xs leading-snug text-[var(--mw-text-muted)]">{description}</p>}
    </div>
  );
}
