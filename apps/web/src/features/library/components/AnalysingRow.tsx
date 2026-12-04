'use client';

import { Button } from '@/components/ui';
import { percent, stageViews, useAddSong } from '@/features/upload';
import { useT } from '@/i18n';

/** "Analysing now": the upload running in the Add song drawer, as a row of the library, with its stage in plain words. */
export function AnalysingRow() {
  const t = useT('library');
  const upload = useT('upload');
  const status = useAddSong((s) => s.status);
  const openDrawer = useAddSong((s) => s.openDrawer);
  if (!status) return null;
  const value = percent(status.progress);
  const active = status.phase === 'analysing' ? stageViews(status.stage, 'running').find((s) => s.state === 'active') : undefined;
  const detail =
    status.phase === 'error'
      ? upload.error(status.errorKey ?? 'UNKNOWN')
      : status.phase === 'uploading'
        ? upload('uploading')
        : status.queuePosition != null && status.queuePosition > 0
          ? upload('queued', { count: status.queuePosition })
          : active
            ? upload(`stage.${active.id}`)
          : upload('analysing');
  return (
    <section aria-labelledby="library-analysing" className="space-y-3">
      <h2 id="library-analysing" className="text-lg font-semibold">
        {t('analysing.title')}
      </h2>
      <div
        role={status.phase === 'error' ? 'alert' : 'status'}
        className="flex items-center gap-3 rounded-[var(--mw-r-md)] border border-[var(--mw-border)] bg-[var(--mw-surface)] p-3"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <p className="truncate text-sm font-medium" title={status.title}>
            {status.title}
          </p>
          <p className={`truncate text-xs ${status.phase === 'error' ? 'text-[var(--mw-danger)]' : 'text-[var(--mw-text-muted)]'}`}>{detail}</p>
          {status.phase !== 'error' && (
            <div
              role="progressbar"
              aria-label={upload('progressLabel')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={value}
              className="h-1 w-full overflow-hidden rounded-full bg-[var(--mw-surface-2)]"
            >
              <div className="h-full bg-[var(--mw-primary)] transition-[width]" style={{ width: `${value}%` }} />
            </div>
          )}
        </div>
        <Button size="sm" onClick={() => openDrawer()}>
          {status.phase === 'error' ? t('analysing.retry') : t('analysing.open')}
        </Button>
      </div>
    </section>
  );
}
