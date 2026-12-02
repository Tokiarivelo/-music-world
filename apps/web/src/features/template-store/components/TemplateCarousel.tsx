'use client';

import Link from 'next/link';
import { useState } from 'react';
import { MiniatureCarousel, type MiniatureItem } from '@/features/world-view';
import { useT } from '@/i18n';
import type { StoreTemplate } from '@/templates/generated';
import { STORE_ROUTES } from '../consts/template-store.consts';
import { EditCopyLink } from './EditCopyLink';

interface TemplateCarouselProps {
  items: readonly StoreTemplate[];
}

/** The published templates as 3D miniatures to turn and zoom (view only), with "Use this template" under the one shown. */
export function TemplateCarousel({ items }: TemplateCarouselProps) {
  const t = useT('store');
  const [index, setIndex] = useState(0);
  if (items.length === 0) return null;
  const byId = new Map(items.map((i) => [i.id, i]));
  const shown: MiniatureItem[] = items.map((i) => ({ id: i.id, name: i.template.name, caption: `${t('by', { author: i.author.displayName })} · ${t('license', { license: i.template.license })}`, template: i.template }));
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-white/10 bg-white/5 p-3">
      <h2 className="text-xl font-semibold">{t('carouselTitle')}</h2>
      <p className="text-sm opacity-80">{t('carouselIntro')}</p>
      <MiniatureCarousel
        items={shown}
        index={index}
        onIndex={setIndex}
        what={t('carouselTitle')}
        actions={(item) => {
          const store = byId.get(item.id);
          return store ? (
            <div className="flex flex-col items-center gap-1">
              <Link className="rounded-full bg-[var(--mw-primary)] px-4 py-2 text-center text-sm font-medium text-black" href={STORE_ROUTES.play(store.id)}>
                {t('use')}
              </Link>
              <EditCopyLink template={store.template} className="text-sm underline" />
            </div>
          ) : null;
        }}
      />
    </section>
  );
}
