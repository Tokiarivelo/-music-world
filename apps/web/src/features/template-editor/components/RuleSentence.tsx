'use client';

import { useT } from '@/i18n';
import type { Rule } from '../consts/template-editor.consts';
import { useKindLabel } from '../hooks/use-kind-label';

/** A rule read as a sentence: "When the bass plays and the pitch is <48, build Spike." */
export function RuleSentence({ rule }: { rule: Rule }) {
  const t = useT('editor');
  const kindLabel = useKindLabel();
  const { stem, pitch, velocity, chord } = rule.when;
  const parts = [
    stem ? t('rule.when.stem', { stem: t(`stem.${stem}`) }) : null,
    pitch ? t('rule.when.pitch', { pitch }) : null,
    velocity ? t('rule.when.velocity', { velocity }) : null,
    chord === null ? null : t(chord ? 'rule.when.chordYes' : 'rule.when.chordNo'),
  ].filter((p): p is string => p !== null);
  const when = parts.length === 0 ? t('rule.when.always') : parts.join(t('rule.when.join'));
  return <p className="text-sm font-medium">{t('rule.sentence', { when, kind: kindLabel(rule.spawn) })}</p>;
}
