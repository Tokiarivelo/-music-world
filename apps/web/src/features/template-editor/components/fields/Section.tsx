import { useId, type ReactNode } from 'react';
import { PanelHeader } from '@/components/ui';

interface SectionProps {
  title: string;
  /** One short sentence: what this group of fields changes in the world. */
  help?: string;
  /** Right side of the header: a count, a small button. */
  actions?: ReactNode;
  children: ReactNode;
}

/**
 * A group of fields of the editor: the Panel look of design system v2 (`--mw-surface`, border, titled header) on a
 * `fieldset`, so assistive technology reads the group and its title once. The legend holds the header.
 */
export function Section({ title, help, actions, children }: SectionProps) {
  const id = useId();
  return (
    <fieldset className="min-w-0 shrink-0 overflow-hidden rounded-[var(--mw-r-md)] border border-[var(--mw-border)] bg-[var(--mw-surface)] p-0">
      <legend className="float-left w-full p-0">
        <PanelHeader id={id} title={title} description={help} actions={actions} />
      </legend>
      <div className="clear-both flex flex-col gap-3 p-3">{children}</div>
    </fieldset>
  );
}
