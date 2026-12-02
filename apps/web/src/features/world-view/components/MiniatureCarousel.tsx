'use client';

import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';
import { useT } from '@/i18n';
import type { PlanId } from '@/engine/base-plan';
import type { Template } from '@/templates/generated';
// Loaded on demand: the template store is a light page and must not carry three.js (scripts/check-bundle.mjs).
const WorldMiniature = dynamic(() => import('./WorldMiniature').then((m) => m.WorldMiniature), { ssr: false });

export interface MiniatureItem {
  id: string;
  name: string;
  caption?: string;
  template: Template;
  plan?: PlanId | null;
}

export interface MiniatureCarouselProps {
  items: readonly MiniatureItem[];
  index: number;
  onIndex(index: number): void;
  /** What the carousel shows ("Ground plans", "Templates"): names the region for screen readers. */
  what: string;
  /** Actions under the current item (a link, a button). */
  actions?: (item: MiniatureItem) => ReactNode;
}

/** A carousel of 3D miniatures: one canvas for the current item, previous / next, dots. Items cannot be edited here. */
export function MiniatureCarousel({ items, index, onIndex, what, actions }: MiniatureCarouselProps) {
  const t = useT('world');
  if (items.length === 0) return <p className="text-sm opacity-80">{t('carousel.empty')}</p>;
  const current = items[Math.min(items.length - 1, Math.max(0, index))]!;
  const at = items.indexOf(current);
  const go = (n: number): void => onIndex((n + items.length) % items.length);
  return (
    <section aria-roledescription="carousel" aria-label={t('carousel.label', { what })} className="flex flex-col gap-2">
      <div className="relative">
        <WorldMiniature template={current.template} plan={current.plan} className="aspect-[4/3] w-full bg-black/20" />
        {items.length > 1 && (
          <>
            <button type="button" onClick={() => go(at - 1)} aria-label={t('carousel.previous')} className="absolute left-1 top-1/2 -translate-y-1/2 rounded-full bg-black/50 px-3 py-2 text-lg leading-none focus-visible:ring-2 focus-visible:ring-[var(--mw-accent)]">
              ‹
            </button>
            <button type="button" onClick={() => go(at + 1)} aria-label={t('carousel.next')} className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full bg-black/50 px-3 py-2 text-lg leading-none focus-visible:ring-2 focus-visible:ring-[var(--mw-accent)]">
              ›
            </button>
          </>
        )}
      </div>
      <div aria-live="polite" className="text-center">
        <p className="font-semibold">{current.name}</p>
        {current.caption && <p className="text-xs opacity-75">{current.caption}</p>}
        <p className="text-xs opacity-60">{t('carousel.position', { n: at + 1, total: items.length })}</p>
      </div>
      {items.length > 1 && (
        <div className="flex flex-wrap justify-center gap-1.5">
          {items.map((item, i) => (
            <button key={item.id} type="button" onClick={() => onIndex(i)} aria-label={t('carousel.goto', { name: item.name })} aria-current={i === at} className={`h-2.5 w-2.5 rounded-full ${i === at ? 'bg-[var(--mw-primary)]' : 'bg-white/30'}`} />
          ))}
        </div>
      )}
      {actions?.(current)}
    </section>
  );
}
