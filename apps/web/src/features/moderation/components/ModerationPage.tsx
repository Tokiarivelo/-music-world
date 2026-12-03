'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { useT } from '@/i18n';
import { isEditableTarget } from '@/xr/navigation/navigation-input';
import { useDeferredDecision } from '../hooks/use-deferred-decision';
import { useModerationQueue, type ModerationApi } from '../hooks/use-moderation-queue';
import { QueueList } from './QueueList';
import { ReviewPane } from './ReviewPane';

interface ModerationPageProps {
  /** Injected in tests; defaults to `/api/moderation`. */
  api?: ModerationApi;
  /** Seconds a decision can be undone; injected in tests. */
  undoMs?: number;
}

/** The review queue of reported (hidden) templates, as a split view: queue left, the selected one right. */
export function ModerationPage({ api, undoMs }: ModerationPageProps) {
  const t = useT('moderation');
  const queue = useModerationQueue(api);
  const deferred = useDeferredDecision(queue.decide, undoMs);
  // Hidden while its decision waits (undo) or is being sent; on success the queue drops it, on failure it comes back.
  const open = queue.items.filter((i) => i.template.id !== deferred.last?.storeId && i.template.id !== queue.pending);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const index = Math.max(0, open.findIndex((i) => i.template.id === selectedId));
  const selected = open[index] ?? null;

  const { decide, undo } = deferred;
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || isEditableTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 'u') undo();
      else if (!selected) return;
      else if (key === 'a') decide(selected.template.id, 'restore');
      else if (key === 'r') decide(selected.template.id, 'remove');
      else if (key === 'j') setSelectedId(open[Math.min(open.length - 1, index + 1)]?.template.id ?? null);
      else if (key === 'k') setSelectedId(open[Math.max(0, index - 1)]?.template.id ?? null);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [decide, undo, selected, open, index]);

  return (
    <section className="flex flex-col gap-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="text-sm text-[var(--mw-text-muted)]">{t('intro')}</p>
      </header>
      {queue.errorKey && (
        <p role="alert" className="text-sm text-[var(--mw-danger)]">
          {t.error(queue.errorKey)}
        </p>
      )}
      {deferred.last && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-[var(--mw-r-md)] border border-[var(--mw-border)] bg-[var(--mw-surface)] px-3 py-2 text-sm">
          <span>{t(deferred.last.decision === 'restore' ? 'decided.restore' : 'decided.remove')}</span>
          <Button size="sm" onClick={deferred.undo}>
            {t('undo')}
          </Button>
        </div>
      )}
      {queue.status === 'loading' && <p role="status">{t('loading')}</p>}
      {queue.status === 'ready' && open.length === 0 && !deferred.last && <p>{t('empty')}</p>}
      {open.length > 0 && (
        <div className="flex flex-col gap-4 md:flex-row md:items-start">
          <div className="md:w-72 md:shrink-0">
            <QueueList items={open} selectedId={selected?.template.id ?? null} onSelect={setSelectedId} />
            {queue.hasMore && (
              <Button onClick={queue.loadMore} className="mt-2 w-full">
                {t('more')}
              </Button>
            )}
          </div>
          {selected && (
            <div className="min-w-0 flex-1">
              <ReviewPane item={selected} disabled={queue.pending !== null} onDecide={(d) => decide(selected.template.id, d)} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
