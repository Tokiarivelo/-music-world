'use client';

import { Icon, Popover } from '@/components/ui';
import { ReduceEffectsSwitch, ThemeSwitcher } from '@/features/theme';
import { LanguageSwitch, useT } from '@/i18n';

/** Settings of the play page (it has no shell): theme, language and reduce effects, opening upward from the transport bar. */
export function PlayerSettings() {
  const t = useT('player');
  return (
    <Popover
      label={t('settings')}
      placement="top"
      triggerClassName="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--mw-surface-2)]"
      trigger={<Icon name="settings" />}
    >
      {() => (
        <div className="flex flex-col gap-2 p-1">
          <ThemeSwitcher />
          <LanguageSwitch />
          <ReduceEffectsSwitch />
        </div>
      )}
    </Popover>
  );
}
