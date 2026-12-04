'use client';

import Link from 'next/link';
import { Button, buttonClassName, Icon } from '@/components/ui';
import { useAddSong } from '@/features/upload';
import { useT } from '@/i18n';
import { CATALOG_ANCHOR, DEMO_COVER, STORE_PATH } from '../consts/library.consts';

/** First row of the library: the pinned demo with its world as cover, and the two ways in (demo, own song). */
export function DemoHero() {
  const t = useT('library');
  const openDrawer = useAddSong((a) => a.openDrawer);
  return (
    <section
      aria-labelledby="library-hero"
      className="flex flex-col gap-4 rounded-[var(--mw-r-lg)] border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4 sm:flex-row sm:items-center sm:p-6"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- same-origin static thumbnail, 512 px WebP */}
      <img src={DEMO_COVER} alt="" width={160} height={160} className="aspect-square w-full rounded-[var(--mw-r-md)] object-cover sm:w-40" />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="space-y-1">
          <h2 id="library-hero" className="text-lg font-semibold">
            {t('demo.title')}
          </h2>
          <p className="text-sm text-[var(--mw-text-muted)]">{t('demo.hint')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={CATALOG_ANCHOR} className={buttonClassName({ variant: 'primary' })}>
            <Icon name="play" size={18} />
            {t('demo.play')}
          </Link>
          <Button onClick={() => openDrawer()}>
            <Icon name="plus" size={18} />
            {t('song.play')}
          </Button>
          <Link href={STORE_PATH} className={buttonClassName({ variant: 'ghost' })}>
            {t('store.browse')}
          </Link>
        </div>
      </div>
    </section>
  );
}
