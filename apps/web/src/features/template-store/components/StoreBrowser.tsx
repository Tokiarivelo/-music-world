'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { Button, Drawer, ResizeHandle, Skeleton, useDockWidth } from '@/components/ui';
import { GhostGuide } from '@/features/onboarding';
import { useT } from '@/i18n';
import type { StoreTemplate } from '@/templates/generated';
import { listStoreTemplates, type StorePage } from '../api/template-store.api';
import { useGallery } from '../hooks/use-gallery';
import { categoryCounts, filterTemplates, STORE_CATEGORIES, STORE_SORTS, type StoreCategory, type StoreSort } from '../lib/store-filter';
import { MyTemplates } from './MyTemplates';
import { StoreInspector } from './StoreInspector';
import { TemplateThumbnail } from './TemplateThumbnail';

type Category = StoreCategory | 'mine';
/** The 3D miniatures (three.js) load only when the disclosure is opened. */
const TemplateCarousel = dynamic(() => import('./TemplateCarousel').then((m) => m.TemplateCarousel), { ssr: false });
const SKELETONS = 8;
/** Same breakpoint as the `lg:` inspector column. */
const WIDE = '(min-width: 1024px)';
const FIELD =
  'h-10 rounded-[var(--mw-r-sm)] border border-[var(--mw-border-strong)] bg-transparent px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)]';

interface StoreBrowserProps {
  signedIn: boolean;
  /** Injected in tests; defaults to `GET /api/templates`. */
  list?: (cursor: string | null, limit: number) => Promise<StorePage>;
}

/** `/templates` in the Resolve "Effects library" layout: categories · search and grid · inspector of the selected world. */
export function StoreBrowser({ signedIn, list = listStoreTemplates }: StoreBrowserProps) {
  const t = useT('store');
  const { status, errorKey, items, hasMore, loadMore } = useGallery(list);
  const [category, setCategory] = useState<Category>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<StoreSort>('featured');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [show3d, setShow3d] = useState(false);
  const inspectorWidth = useDockWidth('store');

  const counts = useMemo(() => categoryCounts(items), [items]);
  const shown = useMemo(
    () => (category === 'mine' ? [] : filterTemplates(items, { category, query, sort })),
    [items, category, query, sort],
  );
  const selected: StoreTemplate | undefined = shown.find((i) => i.id === selectedId) ?? shown[0];
  const categories: Category[] = signedIn ? [...STORE_CATEGORIES, 'mine'] : [...STORE_CATEGORIES];

  const pick = (id: string): void => {
    setSelectedId(id);
    // The inspector is a side column on wide screens; below it opens as a drawer.
    if (!window.matchMedia(WIDE).matches) setInspecting(true);
  };

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start">
      <nav aria-label={t('categories')} className="md:sticky md:top-4 md:w-48 md:shrink-0">
        <ul className="flex gap-1 overflow-x-auto md:flex-col">
          {categories.map((c) => (
            <li key={c}>
              <button
                type="button"
                aria-current={category === c ? 'true' : undefined}
                onClick={() => setCategory(c)}
                className={`flex h-9 w-full items-center justify-between gap-2 whitespace-nowrap rounded-[var(--mw-r-sm)] px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)] ${
                  category === c ? 'bg-[var(--mw-surface-2)] text-[var(--mw-text)] shadow-[inset_3px_0_0_var(--mw-primary)]' : 'text-[var(--mw-text-muted)] hover:bg-[var(--mw-surface)]'
                }`}
              >
                <span>{t(`cat.${c}`)}</span>
                {c !== 'mine' && <span className="font-mono text-xs tabular-nums">{counts[c]}</span>}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <section aria-labelledby="store-title" className="flex min-w-0 flex-1 flex-col gap-4">
        <header className="space-y-1">
          <h1 id="store-title" className="text-2xl font-semibold">
            {t('galleryTitle')}
          </h1>
          <p className="text-sm text-[var(--mw-text-muted)]">{t('galleryIntro')}</p>
        </header>
        {category === 'mine' ? (
          <MyTemplates />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <input type="search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={(e) => setQuery(e.target.value)} className={`${FIELD} min-w-0 flex-1`} />
              <select aria-label={t('sort')} value={sort} onChange={(e) => setSort(e.target.value as StoreSort)} className={FIELD}>
                {STORE_SORTS.map((s) => (
                  <option key={s} value={s} className="bg-[var(--mw-bg)]">
                    {t(`sort.${s}`)}
                  </option>
                ))}
              </select>
            </div>
            <details className="text-sm" onToggle={(e) => setShow3d(e.currentTarget.open)}>
              <summary className="cursor-pointer text-[var(--mw-text-muted)]">{t('carouselTitle')}</summary>
              {/* The 3D miniatures (one WebGL context) exist only while this is open. */}
              {show3d && (
                <div className="mt-2">
                  <TemplateCarousel items={shown} />
                </div>
              )}
            </details>
            <p aria-live="polite" className="text-xs text-[var(--mw-text-muted)]">
              {status === 'ready' && t('count', { count: shown.length })}
            </p>
            <ul aria-label={t('grid')} className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {shown.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={selected?.id === item.id}
                    onClick={() => pick(item.id)}
                    className={`block w-full space-y-2 rounded-[var(--mw-r-md)] p-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)] ${
                      selected?.id === item.id ? 'bg-[var(--mw-surface-2)] ring-2 ring-[var(--mw-primary)]' : 'hover:bg-[var(--mw-surface)]'
                    }`}
                  >
                    <TemplateThumbnail item={item} />
                    <span className="block truncate text-sm font-medium" title={item.template.name}>
                      {item.template.name}
                    </span>
                    <span className="block truncate text-xs text-[var(--mw-text-muted)]">{t('by', { author: item.author.displayName })}</span>
                  </button>
                </li>
              ))}
              {status === 'loading' &&
                Array.from({ length: items.length === 0 ? SKELETONS : 0 }, (_, i) => (
                  <li key={`s${i}`}>
                    <Skeleton className="aspect-square w-full" />
                  </li>
                ))}
            </ul>
            {status === 'ready' && items.length === 0 && (
              <GhostGuide variant="empty" message={t('empty')} action={{ label: t('createFirst'), href: '/editor' }} />
            )}
            {status === 'ready' && items.length > 0 && shown.length === 0 && <p className="text-sm text-[var(--mw-text-muted)]">{t('noMatch')}</p>}
            {status === 'error' && <GhostGuide variant="alert" message={t.error(errorKey)} />}
            {hasMore && status === 'ready' && (
              <Button onClick={loadMore} className="self-center">
                {t('more')}
              </Button>
            )}
          </>
        )}
      </section>

      {category !== 'mine' && selected && (
        <>
          <aside aria-label={t('inspector')} style={{ width: inspectorWidth }} className="relative hidden shrink-0 rounded-[var(--mw-r-md)] border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4 lg:sticky lg:top-4 lg:block">
            <ResizeHandle workspace="store" label={t('inspectorResize')} />
            <StoreInspector item={selected} canReport={signedIn} />
          </aside>
          <div>
            <Drawer open={inspecting} onClose={() => setInspecting(false)} title={t('inspector')} closeLabel={t('inspectorClose')}>
              {inspecting && <StoreInspector item={selected} canReport={signedIn} />}
            </Drawer>
          </div>
        </>
      )}
    </div>
  );
}
