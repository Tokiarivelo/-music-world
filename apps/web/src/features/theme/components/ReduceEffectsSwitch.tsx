'use client';

import { FOCUS_RING } from '@/components/ui';
import { useT } from '@/i18n';
import { useEffectsPrefs } from '../store/effects.store';

/** The "Reduce effects" switch of the account menu. */
export function ReduceEffectsSwitch() {
  const t = useT('theme');
  const reduced = useEffectsPrefs((s) => s.reduced);
  const setReduced = useEffectsPrefs((s) => s.setReduced);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={reduced}
      onClick={() => setReduced(!reduced)}
      className={`flex h-9 w-full items-center justify-between gap-3 rounded-[var(--mw-r-sm)] px-2 text-sm hover:bg-[var(--mw-surface-2)] ${FOCUS_RING}`}
    >
      <span>{t('reduceEffects')}</span>
      <span aria-hidden="true" className={`relative h-5 w-9 rounded-full transition-colors ${reduced ? 'bg-[var(--mw-primary)]' : 'bg-[var(--mw-border-strong)]'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-[var(--mw-text)] transition-[left] ${reduced ? 'left-4' : 'left-0.5'}`} />
      </span>
    </button>
  );
}
