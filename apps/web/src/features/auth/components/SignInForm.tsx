'use client';

import { useT } from '@/i18n';
import { signInWithGoogle } from '../actions/sign-in-google';

/** "Continue with Google": the only way in (no password, no e-mail link). */
export function SignInForm({ failed = false }: { failed?: boolean }) {
  const t = useT('auth');
  return (
    <form action={signInWithGoogle} className="flex w-full max-w-sm flex-col gap-3">
      <h1 className="text-2xl font-semibold text-[var(--mw-primary)]">{t('title')}</h1>
      <p className="text-sm opacity-80">{t('intro')}</p>
      <button type="submit" className="rounded-full bg-[var(--mw-primary)] px-4 py-2 font-medium text-black">
        {t('google')}
      </button>
      {failed && (
        <p role="alert" className="text-[var(--mw-accent)]">
          {t('failed')}
        </p>
      )}
    </form>
  );
}
