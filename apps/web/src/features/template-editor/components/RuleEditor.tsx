'use client';

import { Icon, IconButton } from '@/components/ui';
import { useT } from '@/i18n';
import { COLOR_ROLES, HEIGHT_SOURCES, STEMS, type Rule } from '../consts/template-editor.consts';
import type { SectionProps } from '../interfaces/section.types';
import { moveRule, removeRule, updateRule } from '../lib/editor-model';
import { firstError } from '../lib/editor-validate';
import { KindSelect } from './KindSelect';
import { RuleSentence } from './RuleSentence';
import { SelectInput } from './fields/SelectInput';
import { TextInput } from './fields/TextInput';

interface RuleEditorProps extends SectionProps {
  index: number;
  rule: Rule;
}

const ANY = '';
const CHORD_VALUES = { [ANY]: null, yes: true, no: false } as const;

function chordValue(chord: boolean | null): string {
  return chord === null ? ANY : chord ? 'yes' : 'no';
}

/** One note rule as a card: the sentence on top, then "when" conditions and the "build" choices in two groups. */
export function RuleEditor({ draft, errors, update, index, rule }: RuleEditorProps) {
  const t = useT('editor');
  const n = index + 1;
  const at = (field: string) => firstError(errors, `mappings.${index}.${field}`);
  const change = (fn: (r: Rule) => Rule) => update((d) => updateRule(d, index, fn));
  const last = draft.mappings.length - 1;
  return (
    <li className="flex flex-col gap-3 rounded-[var(--mw-r-md)] border border-[var(--mw-border)] bg-[var(--mw-surface-2)] p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--mw-text-muted)]">{t('rule.title', { n })}</h4>
          <RuleSentence rule={rule} />
        </div>
        <div className="flex shrink-0 gap-0.5">
          <IconButton label={t('rule.up', { n })} size="sm" disabled={index === 0} onClick={() => update((d) => moveRule(d, index, index - 1))}>
            <span aria-hidden="true">↑</span>
          </IconButton>
          <IconButton label={t('rule.down', { n })} size="sm" disabled={index === last} onClick={() => update((d) => moveRule(d, index, index + 1))}>
            <span aria-hidden="true">↓</span>
          </IconButton>
          <IconButton label={t('rule.remove', { n })} size="sm" disabled={draft.mappings.length <= 1} onClick={() => update((d) => removeRule(d, index))}>
            <Icon name="trash" size={16} />
          </IconButton>
        </div>
      </div>
      <fieldset className="flex flex-col gap-3 rounded-[var(--mw-r-sm)] border border-[var(--mw-border)] p-3">
        <legend className="px-1 text-xs font-semibold">{t('rule.group.when')}</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectInput
            label={`${t('rule.stem')} (${n})`}
            hint={t('rule.hint.stem')}
            value={rule.when.stem ?? ANY}
            options={[{ value: ANY, label: t('rule.stemAny') }, ...STEMS.map((s) => ({ value: s, label: t(`stem.${s}`) }))]}
            onChange={(v) => change((r) => ({ ...r, when: { ...r.when, stem: v === ANY ? null : (v as (typeof STEMS)[number]) } }))}
          />
          <SelectInput
            label={`${t('rule.chord')} (${n})`}
            hint={t('rule.hint.chord')}
            value={chordValue(rule.when.chord)}
            options={[
              { value: ANY, label: t('rule.chordAny') },
              { value: 'yes', label: t('rule.chordYes') },
              { value: 'no', label: t('rule.chordNo') },
            ]}
            onChange={(v) => change((r) => ({ ...r, when: { ...r.when, chord: CHORD_VALUES[v as keyof typeof CHORD_VALUES] ?? null } }))}
          />
          <TextInput
            label={`${t('rule.pitch')} (${n})`}
            value={rule.when.pitch ?? ''}
            hint={t('rule.pitchHint')}
            error={at('when.pitch')}
            onChange={(v) => change((r) => ({ ...r, when: { ...r.when, pitch: v === '' ? null : v } }))}
          />
          <TextInput
            label={`${t('rule.velocity')} (${n})`}
            value={rule.when.velocity ?? ''}
            hint={t('rule.velocityHint')}
            error={at('when.velocity')}
            onChange={(v) => change((r) => ({ ...r, when: { ...r.when, velocity: v === '' ? null : v } }))}
          />
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-3 rounded-[var(--mw-r-sm)] border border-[var(--mw-border)] p-3">
        <legend className="px-1 text-xs font-semibold">{t('rule.group.then')}</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <KindSelect
            label={`${t('rule.spawn')} (${n})`}
            hint={t('rule.hint.spawn')}
            value={rule.spawn}
            recipes={draft.recipes}
            error={at('spawn')}
            onChange={(spawn) => change((r) => ({ ...r, spawn }))}
          />
          <SelectInput
            label={`${t('rule.heightFrom')} (${n})`}
            hint={t('rule.hint.heightFrom')}
            value={rule.heightFrom}
            options={HEIGHT_SOURCES.map((h) => ({ value: h, label: t(`height.${h}`) }))}
            onChange={(v) => change((r) => ({ ...r, heightFrom: v as Rule['heightFrom'] }))}
          />
          <SelectInput
            label={`${t('rule.colorRole')} (${n})`}
            hint={t('rule.hint.colorRole')}
            value={rule.colorRole ?? ANY}
            options={[{ value: ANY, label: t('rule.colorGradient') }, ...COLOR_ROLES.map((c) => ({ value: c, label: t(`role.${c}`) }))]}
            onChange={(v) => change((r) => ({ ...r, colorRole: v === ANY ? null : (v as (typeof COLOR_ROLES)[number]) }))}
          />
        </div>
      </fieldset>
    </li>
  );
}
