'use client';

import { GLASS_PILL } from '@/lib/glass';
import { useRouter } from 'next/navigation';
import { isLocale, LOCALES, LOCALE_NAMES } from './config';
import { useLocale, useT } from './provider';

/** Language select (keyboard accessible); options are named in their own language. `bar`: the opaque look of the shell's top bar. */
export function LanguageSwitch({ variant = 'glass' }: { variant?: 'glass' | 'bar' }) {
  const t = useT('common');
  const router = useRouter();
  const { locale, setLocale } = useLocale();
  return (
    <select
      aria-label={t('language')}
      className={
        variant === 'bar'
          ? 'h-8 rounded-full border border-[var(--mw-border-strong)] bg-[var(--mw-surface)] px-2 text-sm text-[var(--mw-text)] hover:bg-[var(--mw-surface-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mw-focus)]'
          : `${GLASS_PILL} px-3 py-1 text-sm`
      }
      onChange={(e) => {
        const next = e.target.value;
        if (!isLocale(next)) return;
        setLocale(next);
        router.refresh(); // re-renders the server parts (title, home) without remounting the client tree
      }}
      value={locale}
    >
      {LOCALES.map((code) => (
        <option key={code} lang={code} value={code}>
          {LOCALE_NAMES[code]}
        </option>
      ))}
    </select>
  );
}
