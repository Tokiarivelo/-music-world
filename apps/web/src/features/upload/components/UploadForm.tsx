'use client';

import { GhostGuide } from '@/features/onboarding';
import { useT } from '@/i18n';
import type { UploadDeps } from '../hooks/use-upload';
import { UploadPanel } from './UploadPanel';

/** `/upload` (deep link; the shell opens the same form in the Add song drawer). */
export function UploadForm({ deps }: { deps?: Partial<UploadDeps> }) {
  const t = useT('upload');
  return (
    <div className="w-full max-w-xl space-y-6">
      <header className="space-y-2 text-center">
        <h1 className="text-3xl font-semibold text-[var(--mw-primary-text)] sm:text-4xl">{t('title')}</h1>
        <p className="text-sm text-[var(--mw-text-muted)]">{t('intro')}</p>
      </header>
      <GhostGuide message={t('ghostHint')} />
      <div className="rounded-[var(--mw-r-lg)] border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4 sm:p-6">
        <UploadPanel deps={deps} />
      </div>
    </div>
  );
}
