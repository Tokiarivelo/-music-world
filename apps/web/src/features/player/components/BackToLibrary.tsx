'use client';

import Link from 'next/link';
import { FOCUS_RING, Icon } from '@/components/ui';
import { useT } from '@/i18n';

/** First button of the transport bar on the play page: back to the library (the shell is hidden over the world). */
export function BackToLibrary() {
  const t = useT('player');
  return (
    <Link
      href="/"
      aria-label={t('backToLibrary')}
      title={t('backToLibrary')}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-[var(--mw-surface-2)] ${FOCUS_RING}`}
    >
      <Icon name="library" />
    </Link>
  );
}
