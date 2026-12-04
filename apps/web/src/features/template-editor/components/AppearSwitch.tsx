'use client';

import { Segmented } from '@/components/ui';
import type { PlacedAppear } from '@/features/map-creator';
import { useT } from '@/i18n';

/** "Appears: At the start / With the notes", for the place tool and for a placed object. */
export function AppearSwitch({ value, onChange, showHelp = false }: { value: PlacedAppear; onChange(value: PlacedAppear): void; showHelp?: boolean }) {
  const t = useT('editor');
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium">{t('placed.appear')}</span>
      <Segmented
        label={t('placed.appear')}
        value={value}
        onChange={onChange}
        options={[
          { value: 'start', label: t('placed.appear.start') },
          { value: 'notes', label: t('placed.appear.notes') },
        ]}
      />
      {showHelp && <p className="text-xs text-[var(--mw-text-muted)]">{t(value === 'start' ? 'placed.appear.startHelp' : 'placed.appear.notesHelp')}</p>}
    </div>
  );
}
