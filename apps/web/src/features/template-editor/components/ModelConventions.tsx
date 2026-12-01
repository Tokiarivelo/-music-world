'use client';

import { useMemo } from 'react';
import { useT } from '@/i18n';
import type { ModelBlock } from '@/xr/shapes/model-bake';
import type { ModelParts } from '@/xr/shapes/model-parts';
import { BUTTON } from '../consts/ui.consts';
import { applyConventionFix, checkConventions } from '../lib/model-conventions';
import { Section } from './fields/Section';

export interface ModelConventionsProps {
  block: ModelBlock;
  parts: ModelParts;
  onChange(block: ModelBlock): void;
}

const MARK = { ok: '✓', info: 'ℹ', warn: '⚠' } as const;

/** What an authored or imported model lacks of the Music World conventions, with the fixes that are one click (spec 13, 3.6). */
export function ModelConventions({ block, parts, onChange }: ModelConventionsProps) {
  const t = useT('editor');
  const findings = useMemo(() => checkConventions(parts, block), [parts, block]);
  return (
    <Section title={t('conventions.title')}>
      <ul className="flex flex-col gap-2">
        {findings.map((f) => (
          <li key={f.id} className="flex flex-col gap-1 text-xs">
            <span>
              <span aria-hidden="true">{MARK[f.level]} </span>
              <span className="sr-only">{t(`conventions.level.${f.level}`)}: </span>
              {t(`conventions.${f.id}.${f.level === 'ok' ? 'ok' : 'bad'}`, f.values)}
              {f.auto ? ` ${t('conventions.auto')}` : ''}
            </span>
            {f.fix && (
              <button type="button" className={`${BUTTON} self-start`} onClick={() => onChange(applyConventionFix(block, f.fix!))}>
                {t(`conventions.fix.${f.fix}`)}
              </button>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}
