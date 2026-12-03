'use client';

import Link from 'next/link';
import { buttonClassName, Skeleton } from '@/components/ui';
import { listStoreTemplates, TemplateThumbnail, useGallery, type StoreTemplatePage } from '@/features/template-store';
import { useT } from '@/i18n';
import { FEATURED_LIMIT, STORE_PATH } from '../consts/library.consts';

/** Stable reference: `useGallery` reloads when its loader changes. */
const listFeatured = (cursor: string | null): Promise<StoreTemplatePage> => listStoreTemplates(cursor, FEATURED_LIMIT);

/** The first worlds of the store. Not essential: when the store cannot be reached the row is simply absent. */
export function FeaturedWorlds() {
  const t = useT('library');
  const { status, items } = useGallery(listFeatured);
  if (status === 'error' || (status === 'ready' && items.length === 0)) return null;
  const shown = items.slice(0, FEATURED_LIMIT);
  return (
    <section aria-labelledby="library-featured" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="library-featured" className="text-lg font-semibold">
          {t('featured.title')}
        </h2>
        <Link href={STORE_PATH} className={buttonClassName({ variant: 'ghost', size: 'sm' })}>
          {t('featured.all')}
        </Link>
      </div>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {status === 'loading'
          ? Array.from({ length: FEATURED_LIMIT }, (_, i) => (
              <li key={i}>
                <Skeleton className="aspect-square w-full" />
              </li>
            ))
          : shown.map((item) => (
              <li key={item.id} className="space-y-2">
                <Link
                  href={STORE_PATH}
                  aria-label={t('featured.open', { name: item.template.name })}
                  className="block rounded-[var(--mw-r-md)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mw-focus)]"
                >
                  <TemplateThumbnail item={item} />
                </Link>
                <p className="truncate text-sm" title={item.template.name}>
                  {item.template.name}
                </p>
              </li>
            ))}
      </ul>
    </section>
  );
}
