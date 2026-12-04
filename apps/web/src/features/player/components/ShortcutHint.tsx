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

/**
 * The keyboard button of the transport bar (opens the shortcut sheet) and, on the first visit, a bubble above it:
 * "Press ? for every keyboard shortcut", until dismissed or used (remembered in this browser).
 */
export function ShortcutHint({ onOpen }: { onOpen(): void }) {
  const t = useT('player');
  const seen = useSyncExternalStore(noop, readSeen, () => true);
  const [closed, setClosed] = useState(false);
  const close = (): void => {
    setClosed(true);
    try {
      window.localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // private mode: shown again next time
    }
  };
  return (
    <div className="relative max-md:hidden">
      <IconButton
        label={t('keys.open')}
        onClick={() => {
          close();
          onOpen();
        }}
      >
        <Icon name="keyboard" />
      </IconButton>
      {!seen && !closed && (
        <div role="note" className="absolute bottom-full right-0 mb-2 hidden lg:flex items-center gap-2 whitespace-nowrap rounded-full border border-[var(--mw-border)] bg-[var(--mw-surface)] py-1 pl-4 pr-1 text-sm shadow-[var(--mw-shadow-2)]">
          <span>
            {t('hint.before')} <Kbd>?</Kbd> {t('hint.after')}
          </span>
          <IconButton size="sm" label={t('hint.close')} onClick={close}>
            <Icon name="close" size={14} />
          </IconButton>
        </div>
      )}
    </div>
  );
}
