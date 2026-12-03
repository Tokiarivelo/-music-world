'use client';

import Link from 'next/link';
import { Icon } from '@/components/ui';
import { useT } from '@/i18n';

/** Top-left of the play page: back to the library (the shell is hidden over the full-screen world). */
export function BackToLibrary() {
  const t = useT('player');
  return (
    <Link
      href="/"
      aria-label={t('backToLibrary')}
      title={t('backToLibrary')}
      className="absolute left-3 top-3 z-10 inline-flex h-10 items-center gap-2 rounded-full border border-[var(--mw-border)] bg-[var(--mw-surface)]/90 px-3 text-sm shadow-[var(--mw-shadow-1)] hover:bg-[var(--mw-surface-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)]"
    >
      <Icon name="library" size={18} />
      <span className="max-sm:sr-only">{t('library')}</span>
    </Link>
  );
}
