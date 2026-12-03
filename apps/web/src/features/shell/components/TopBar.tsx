'use client';

import Link from 'next/link';
import { Button, Icon } from '@/components/ui';
import { useAddSong } from '@/features/upload';
import { useT } from '@/i18n';
import { AccountControl } from './AccountControl';

/** Top bar: logo, Add song, and the account menu (theme, language, reduce effects, sign in / out). */
export function TopBar() {
  const t = useT('shell');
  const common = useT('common');
  const openDrawer = useAddSong((a) => a.openDrawer);
  return (
    <header className="fixed inset-x-0 top-0 z-[var(--mw-z-dock)] flex h-14 items-center gap-3 border-b border-[var(--mw-border)] bg-[var(--mw-bg)] px-3 sm:px-4">
      <Link href="/" className="hidden shrink-0 text-base font-semibold min-[480px]:block text-[var(--mw-primary-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)]">
        {common('appName')}
      </Link>
      <div className="flex-1" />
      <Button variant="primary" size="sm" aria-label={t('addSong')} onClick={() => openDrawer()} className="max-sm:w-8 max-sm:px-0">
        <Icon name="plus" size={16} />
        <span className="sr-only sm:not-sr-only">{t('addSong')}</span>
      </Button>
      <AccountControl />
    </header>
  );
}
