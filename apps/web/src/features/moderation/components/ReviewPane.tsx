import { Kbd } from '@/components/ui';
import { TemplatePreview } from '@/features/template-store';
import { useT } from '@/i18n';
import type { QueueItem } from '../api/moderation.api';
import type { Decision } from '../consts/moderation.consts';
import { customisedGenerators } from '../lib-generators';
import { DecisionButtons } from './DecisionButtons';
import { ReasonList } from './ReasonList';

interface ReviewPaneProps {
  item: QueueItem;
  disabled: boolean;
  onDecide(decision: Decision): void;
}

/** Right side of the review: the world, who made it, why it was reported, and the two decisions with their keys. */
export function ReviewPane({ item, disabled, onDecide }: ReviewPaneProps) {
  const t = useT('moderation');
  const { template } = item.template;
  const tuned = customisedGenerators(template);
  return (
    <section aria-label={t('review')} className="flex flex-col gap-3 rounded-[var(--mw-r-md)] border border-[var(--mw-border)] bg-[var(--mw-surface)] p-4">
      <TemplatePreview template={template} />
      <h2 className="text-lg font-semibold">{template.name}</h2>
      <p className="text-xs text-[var(--mw-text-muted)]">
        {t('by', { author: item.template.author.displayName })} · {t('reports', { count: item.reportCount })}
      </p>
      {tuned.length > 0 && <p className="text-xs text-[var(--mw-text-muted)]">{t('customised', { groups: tuned.map((g) => t(`generator.${g}`)).join(', ') })}</p>}
      <ReasonList reasons={item.reasons} />
      <DecisionButtons disabled={disabled} onDecide={onDecide} />
      <p className="flex flex-wrap items-center gap-1 text-xs text-[var(--mw-text-muted)]">
        <Kbd>A</Kbd> {t('restore')} · <Kbd>R</Kbd> {t('remove')} · <Kbd>J</Kbd>
        <Kbd>K</Kbd> {t('move')} · <Kbd>U</Kbd> {t('undo')}
      </p>
    </section>
  );
}
