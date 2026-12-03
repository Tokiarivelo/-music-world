import { Button } from '@/components/ui';
import { useT } from '@/i18n';
import type { Decision } from '../consts/moderation.consts';

interface DecisionButtonsProps {
  disabled: boolean;
  onDecide(decision: Decision): void;
}

/** Restore (publish again) or remove (delete for good, so never the primary button). */
export function DecisionButtons({ disabled, onDecide }: DecisionButtonsProps) {
  const t = useT('moderation');
  return (
    <div className="flex gap-2">
      <Button variant="primary" size="sm" disabled={disabled} onClick={() => onDecide('restore')}>
        {t('restore')}
      </Button>
      <Button size="sm" disabled={disabled} onClick={() => onDecide('remove')}>
        {t('remove')}
      </Button>
    </div>
  );
}
