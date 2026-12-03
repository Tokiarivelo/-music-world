'use client';

import { Segmented, type SegmentedOption } from '@/components/ui';
import { useT } from '@/i18n';
import { isTheme, THEMES, type Theme } from '@/lib/theme';
import { useTheme } from '../hooks/use-theme';

/** Theme choice (Neon, Kiro, Studio) with a swatch drawn by the theme's own tokens (`data-theme` on the swatch). */
export function ThemeSwitcher() {
  const t = useT('theme');
  const { theme, setTheme } = useTheme();
  const options: SegmentedOption<Theme>[] = THEMES.map((id) => ({
    value: id,
    label: t(id),
    leading: (
      <span
        aria-hidden="true"
        data-theme={id}
        className="inline-block h-3 w-3 rounded-full border border-[var(--mw-border-strong)] bg-[var(--mw-primary)]"
      />
    ),
  }));
  return (
    <Segmented
      label={t('label')}
      options={options}
      value={theme}
      onChange={(next) => isTheme(next) && setTheme(next)}
      optionLabelClassName="sr-only sm:not-sr-only"
    />
  );
}
