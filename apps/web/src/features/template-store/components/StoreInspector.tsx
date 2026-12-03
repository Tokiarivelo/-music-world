'use client';

import Link from 'next/link';
import { Badge, buttonClassName } from '@/components/ui';
import { playPath, songCredits } from '@/features/playlist';
import { useQueue } from '@/features/queue';
import { useT, type Translator } from '@/i18n';
import type { StoreTemplate } from '@/templates/generated';
import { STORE_ROUTES } from '../consts/template-store.consts';
import { EditCopyLink } from './EditCopyLink';
import { ReportTemplateButton } from './ReportTemplateButton';
import { TemplateThumbnail } from './TemplateThumbnail';

function providerName(t: Translator<'store'>, id: string): string {
  return id === 'muse' || id === 'bedrock' || id === 'mock' ? t(`provider.${id}`) : id;
}

/** Right panel of the store: the selected world, and what to do with it. */
export function StoreInspector({ item, canReport }: { item: StoreTemplate; canReport: boolean }) {
  const t = useT('store');
  // The song playing or played last (the queue's current one): its world can be swapped for this one.
  const song = useQueue((q) => q.current);
  const { template } = item;
  const generatedBy = template.meta?.generatedBy ?? null;
  const published = item.publishedAt ?? item.createdAt;
  return (
    <div className="flex flex-col gap-3">
      <TemplateThumbnail item={item} />
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{template.name}</h2>
        <p className="text-sm text-[var(--mw-text-muted)]">{t('by', { author: item.author.displayName })}</p>
      </div>
      <div className="flex flex-wrap gap-1">
        {item.featured && <Badge tone="primary">{t('featured')}</Badge>}
        {generatedBy && <Badge tone="secondary">{t('aiLabel', { provider: providerName(t, generatedBy.provider) })}</Badge>}
        <Badge>{t('license', { license: template.license })}</Badge>
      </div>
      <p className="text-xs text-[var(--mw-text-muted)]">{t('publishedOn', { date: published.slice(0, 10) })}</p>
      {song && (
        <Link href={playPath({ id: song.id, templateRef: item.id, planRef: song.planRef })} className={buttonClassName({ variant: 'primary' })}>
          {t('applyToSong', { title: songCredits(song.title).title })}
        </Link>
      )}
      <Link href={STORE_ROUTES.play(item.id)} className={buttonClassName({ variant: song ? 'secondary' : 'primary' })}>
        {t('use')}
      </Link>
      <EditCopyLink template={template} showLabel className={buttonClassName({ variant: 'ghost', size: 'sm' })} />
      {canReport && !item.featured && <ReportTemplateButton storeId={item.id} />}
    </div>
  );
}
