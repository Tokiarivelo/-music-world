'use client';

import { Button } from '@/components/ui';
import { useT } from '@/i18n';

/** The world of this song: its template name and the way to change it (opens the template picker). */
export function WorldTab({ templateName, onChange }: { templateName: string; onChange(): void }) {
  const t = useT('player');
  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <p className="text-xs text-[var(--mw-text-muted)]">{t('world.template')}</p>
        <p className="truncate text-sm font-medium" title={templateName}>
          {templateName}
        </p>
      </div>
      <Button variant="secondary" size="sm" onClick={onChange}>
        {t('world.change')}
      </Button>
    </div>
  );
}
