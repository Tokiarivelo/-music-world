'use client';

import { GhostGuide } from '@/features/onboarding';
import { useT } from '@/i18n';
import { listStoreTemplates, type StorePage } from '../api/template-store.api';
import { useGallery } from '../hooks/use-gallery';
import { TemplateCard } from './TemplateCard';
import { TemplateCarousel } from './TemplateCarousel';

interface TemplateGalleryProps {
  /** Injected in tests; defaults to `GET /api/templates`. */
  list?: (cursor: string | null, limit: number) => Promise<StorePage>;
  /** Signed-in viewers can report templates. */
  signedIn?: boolean;
}

/** `/templates`: the public gallery of published templates. */
export function TemplateGallery({ list = listStoreTemplates, signedIn = false }: TemplateGalleryProps) {
  const t = useT('store');
  const { status, errorKey, items, hasMore, loadMore } = useGallery(list);
  return (
    <section className="flex w-full flex-col gap-4">
      <header>
        <h1 className="text-3xl font-semibold text-[var(--mw-primary)]">{t('galleryTitle')}</h1>
        <p className="opacity-80">{t('galleryIntro')}</p>
      </header>
      <TemplateCarousel items={items} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <TemplateCard key={item.id} item={item} canReport={signedIn} />
        ))}
      </div>
      {status === 'loading' && <p role="status">{t('loading')}</p>}
      {status === 'ready' && items.length === 0 && (
        <GhostGuide variant="empty" message={t('empty')} action={{ label: t('createFirst'), href: '/editor' }} />
      )}
      {status === 'error' && (
        <p role="alert" className="text-[var(--mw-accent)]">
          {t.error(errorKey)}
        </p>
      )}
      {hasMore && status === 'ready' && (
        <button type="button" onClick={loadMore} className="self-center rounded-full border border-white/30 px-4 py-2">
          {t('more')}
        </button>
      )}
    </section>
  );
}
