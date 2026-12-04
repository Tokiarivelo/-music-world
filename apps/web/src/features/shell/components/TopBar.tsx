'use client';

import Link from 'next/link';
import { Button, Icon, IconButton } from '@/components/ui';
import { useAddSong } from '@/features/upload';
import { LanguageSwitch, useT } from '@/i18n';
import { RAIL_ID, useRailOpen } from '@/lib/shell-rail';
import { AccountControl } from './AccountControl';

/** Top bar: rail toggle, logo, Add song, the language switch (always visible) and the account menu (theme, reduce effects, sign in / out). */
export function TopBar() {
  const t = useT('shell');
  const common = useT('common');
  const openDrawer = useAddSong((a) => a.openDrawer);
  const [railOpen, setRailOpen] = useRailOpen();
  return (
    <header className="fixed inset-x-0 top-0 z-[var(--mw-z-dock)] flex h-14 items-center gap-2 border-b border-[var(--mw-border)] bg-[var(--mw-bg)] px-3 sm:gap-3 sm:px-4">
      <IconButton
        label={railOpen ? t('rail.hide') : t('rail.show')}
        size="sm"
        className="hidden md:inline-flex"
        aria-expanded={railOpen}
        aria-controls={RAIL_ID}
        onClick={() => setRailOpen(!railOpen)}
      >
        <Icon name="menu" size={18} />
      </IconButton>
      <Link href="/" className="flex shrink-0 items-center gap-2 text-base font-semibold text-[var(--mw-primary-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)]">
        {/* The animated project icon (GIF, 256 px source): a plain <img>, since the image optimizer would freeze it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/icon-animated.gif" alt="" width={36} height={36} className="size-9 shrink-0" />
        <span className="max-[479px]:sr-only">{common('appName')}</span>
      </Link>
      <div className="flex-1" />
      <Button variant="primary" size="sm" aria-label={t('addSong')} onClick={() => openDrawer()} className="max-sm:w-8 max-sm:px-0">
        <Icon name="plus" size={16} />
        <span className="sr-only sm:not-sr-only">{t('addSong')}</span>
      </Button>
      <LanguageSwitch variant="bar" />
      <AccountControl />
    </header>
  );
}
