'use client';

import { useState, useSyncExternalStore } from 'react';
import { Icon, IconButton, Kbd } from '@/components/ui';
import { useT } from '@/i18n';

const SEEN_KEY = 'mw.shortcutHint.v1';
const noop = (): (() => void) => () => undefined;
const readSeen = (): boolean => {
  try {
    return window.localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true;
  }
};

/** First visit of a play page: "Press ? for the keyboard shortcuts", until dismissed (remembered in this browser). */
export function ShortcutHint() {
  const t = useT('player');
  const seen = useSyncExternalStore(noop, readSeen, () => true);
  const [closed, setClosed] = useState(false);
  if (seen || closed) return null;
  const close = (): void => {
    setClosed(true);
    try {
      window.localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // private mode: shown again next time
    }
  };
  return (
    <div data-cinema-fade role="note" className="absolute left-1/2 top-16 z-10 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--mw-border)] bg-[var(--mw-surface)]/90 py-1 pl-4 pr-1 text-sm shadow-[var(--mw-shadow-1)] md:flex">
      <span>
        {t('hint.before')} <Kbd>?</Kbd> {t('hint.after')}
      </span>
      <IconButton size="sm" label={t('hint.close')} onClick={close}>
        <Icon name="close" size={14} />
      </IconButton>
    </div>
  );
}
