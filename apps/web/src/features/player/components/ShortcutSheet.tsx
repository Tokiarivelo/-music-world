'use client';

import { useEffect, useState } from 'react';
import { Drawer, Kbd } from '@/components/ui';
import { useT, type MessageKey } from '@/i18n';
import { actionForKey, SHORTCUT_SHEET, targetInfo } from '../lib/shortcuts';

/** `?` opens the list of the player and world keys; `Esc` or `?` closes it. Also opened by `open` (the help button). */
export function ShortcutSheet({ open: forced = false, onClose }: { open?: boolean; onClose?(): void }) {
  const t = useT('player');
  const [open, setOpen] = useState(false);
  const shown = open || forced;
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (actionForKey(event, targetInfo(event.target)) !== 'help') return;
      event.preventDefault();
      setOpen((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const close = (): void => {
    setOpen(false);
    onClose?.();
  };
  return (
    <Drawer open={shown} onClose={close} title={t('keys.title')} closeLabel={t('keys.close')}>
      {shown && (
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
          {SHORTCUT_SHEET.map(({ keys, labelKey }) => (
            <div key={labelKey} className="contents">
              <dt className="flex gap-1">
                {keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </dt>
              <dd>{t(labelKey as MessageKey<'player'>)}</dd>
            </div>
          ))}
        </dl>
      )}
    </Drawer>
  );
}
