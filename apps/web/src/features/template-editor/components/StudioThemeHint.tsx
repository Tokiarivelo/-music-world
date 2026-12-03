'use client';

import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui';
import { useTheme } from '@/features/theme';
import { useT } from '@/i18n';

const DISMISSED_KEY = 'mw.studioHint.v1';
const noop = (): (() => void) => () => undefined;
const readDismissed = (): boolean => {
  try {
    return window.localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
};

/** Offers the dense Studio theme (DaVinci Resolve greys) in the editor, once; dismissed or chosen, it is not shown again. */
export function StudioThemeHint() {
  const t = useT('editor');
  const { theme, setTheme } = useTheme();
  const stored = useSyncExternalStore(noop, readDismissed, () => true);
  const [dismissed, setDismissed] = useState(false);
  if (theme === 'studio' || stored || dismissed) return null;
  const close = (): void => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // private mode: shown again next time
    }
  };
  return (
    <div role="note" className="flex flex-wrap items-center gap-2 rounded-[var(--mw-r-sm)] border border-[var(--mw-border)] bg-[var(--mw-surface-2)] p-2">
      <p className="min-w-0 flex-1">{t('studioHint')}</p>
      <Button
        size="sm"
        variant="primary"
        onClick={() => {
          setTheme('studio');
          close();
        }}
      >
        {t('studioUse')}
      </Button>
      <Button size="sm" variant="ghost" onClick={close}>
        {t('studioDismiss')}
      </Button>
    </div>
  );
}
