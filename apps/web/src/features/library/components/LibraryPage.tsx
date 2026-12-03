'use client';

import { Skeleton } from '@/components/ui';
import { AccountMenu } from '@/features/auth';
import { GhostGuide } from '@/features/onboarding';
import { usePlaylist } from '@/features/playlist';
import { useT } from '@/i18n';
import { ContinueListening } from './ContinueListening';
import { UPLOAD_PATH } from '../consts/library.consts';
import { DemoHero } from './DemoHero';
import { FeaturedWorlds } from './FeaturedWorlds';
import { SongList } from './SongList';

/** `/`: the library. The two main actions come first; the songs follow. */
export function LibraryPage() {
  const t = useT('library');
  const { entries, remove, ready } = usePlaylist();
  const songs = entries.filter((e) => e.id !== 'demo');
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-6 p-4 pt-16 sm:p-6 sm:pt-16">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <AccountMenu />
      </header>
      <DemoHero />
      <ContinueListening entries={songs} onRemove={remove} />
      {!ready && (
        <div aria-hidden="true" className="space-y-2">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )}
      {ready && songs.length === 0 && <GhostGuide variant="empty" message={t('empty')} action={{ label: t('empty.action'), href: UPLOAD_PATH }} />}
      {ready && songs.length > 0 && <SongList entries={songs} onRemove={remove} />}
      <FeaturedWorlds />
    </main>
  );
}
