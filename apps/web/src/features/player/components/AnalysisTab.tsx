'use client';

import { Badge } from '@/components/ui';
import { useT } from '@/i18n';
import type { Analysis } from '@/templates/generated';

const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/** What the analysis found: key, tempo, length, notes, and the sections with their time. */
export function AnalysisTab({ analysis }: { analysis: Pick<Analysis, 'key' | 'tempoBpm' | 'durationSec' | 'notes'> & { sections?: Analysis['sections'] } }) {
  const t = useT('player');
  return (
    <div className="flex flex-col gap-3 p-3 text-sm">
      <dl className="grid grid-cols-2 gap-2">
        <div>
          <dt className="text-xs text-[var(--mw-text-muted)]">{t('analysis.key')}</dt>
          <dd>{analysis.key}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--mw-text-muted)]">{t('analysis.tempo')}</dt>
          <dd className="font-mono tabular-nums">{analysis.tempoBpm > 0 ? Math.round(analysis.tempoBpm) : '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--mw-text-muted)]">{t('analysis.duration')}</dt>
          <dd className="font-mono tabular-nums">{clock(analysis.durationSec)}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--mw-text-muted)]">{t('analysis.notes')}</dt>
          <dd className="font-mono tabular-nums">{analysis.notes.length}</dd>
        </div>
      </dl>
      {analysis.sections && analysis.sections.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-[var(--mw-text-muted)]">{t('analysis.sections')}</p>
          <ul className="flex flex-col gap-1">
            {analysis.sections.map((section, index) => (
              <li key={`${section.start}-${index}`} className="flex items-center justify-between gap-2">
                <Badge tone="secondary">{section.label}</Badge>
                <span className="font-mono text-xs tabular-nums text-[var(--mw-text-muted)]">
                  {clock(section.start)}–{clock(section.end)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
