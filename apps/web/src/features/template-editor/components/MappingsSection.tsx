'use client';

import { Badge, Button, Icon } from '@/components/ui';
import { useT } from '@/i18n';
import { MAX_RULES } from '../consts/template-editor.consts';
import type { SectionProps } from '../interfaces/section.types';
import { addRule } from '../lib/editor-model';
import { RuleEditor } from './RuleEditor';
import { Section } from './fields/Section';

/** The note rules, in the order they are tried: each one reads as "When … build …". */
export function MappingsSection(props: SectionProps) {
  const t = useT('editor');
  const { draft, update } = props;
  return (
    <Section title={t('section.mappings')} help={t('help.mappings')} actions={<Badge>{t('rule.badge', { count: draft.mappings.length, max: MAX_RULES })}</Badge>}>
      <p className="text-xs text-[var(--mw-text-muted)]">{t('rule.count', { count: draft.mappings.length, max: MAX_RULES })}</p>
      <ol className="flex flex-col gap-3">
        {draft.mappings.map((rule, index) => (
          // Rules have no identity of their own; the position is the identity (order is the semantics).
          <RuleEditor key={index} {...props} index={index} rule={rule} />
        ))}
      </ol>
      <Button size="sm" className="self-start" disabled={draft.mappings.length >= MAX_RULES} onClick={() => update((d) => addRule(d))}>
        <Icon name="plus" size={14} />
        {t('rule.add')}
      </Button>
    </Section>
  );
}
