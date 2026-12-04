'use client';

import Link from 'next/link';
import { FOCUS_RING, Icon } from '@/components/ui';
import { useT } from '@/i18n';

/** Floating pill at the top left of the play page: back to the library (the site shell is hidden over the world). */
export function BackToLibrary() {
  const t = useT('player');
  return (
    <Link
      href="/"
      data-cinema-fade
      aria-label={t('backToLibrary')}
      title={t('backToLibrary')}
      className={`absolute left-3 top-4 z-20 inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/50 px-4 py-2 text-sm text-white backdrop-blur hover:bg-black/70 max-sm:px-3 ${FOCUS_RING}`}
    >
      <Icon name="library" />
      <span className="max-sm:hidden">{t('backToLibraryShort')}</span>
    </Link>
  );
}
