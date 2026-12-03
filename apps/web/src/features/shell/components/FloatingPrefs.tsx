'use client';

import { ThemeSwitcher } from '@/features/theme';
import { LanguageSwitch, useT } from '@/i18n';

/** Language and theme over the full-screen pages (player, editor, maps) that live outside the shell. */
export function FloatingPrefs() {
  const t = useT('shell');
  return (
    <aside aria-label={t('prefs')} className="fixed left-1/2 top-2 z-30 flex -translate-x-1/2 items-center gap-2">
      <LanguageSwitch />
      {/* Phones: hidden until the account menu (ui-redesign U9); no room next to the nav. */}
      <div className="hidden sm:block">
        <ThemeSwitcher />
      </div>
    </aside>
  );
}
