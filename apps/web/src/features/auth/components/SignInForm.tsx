'use client';

import { Button } from '@/components/ui';
import { useT } from '@/i18n';
import { signInWithGoogle } from '../actions/sign-in-google';

interface SignInFormProps {
  failed?: boolean;
  /** Inside the sign-in dialog: no page title (the dialog has one). */
  compact?: boolean;
}

/** "Continue with Google": the only way in (no password, no e-mail link). */
export function SignInForm({ failed = false, compact = false }: SignInFormProps) {
  const t = useT('auth');
  return (
    <form action={signInWithGoogle} className="flex w-full max-w-sm flex-col gap-3">
      {!compact && <h1 className="text-2xl font-semibold">{t('title')}</h1>}
      <p className="text-sm text-[var(--mw-text-muted)]">{t('value')}</p>
      <p className="text-sm text-[var(--mw-text-muted)]">{t('intro')}</p>
      <Button type="submit" variant="primary">
        {t('google')}
      </Button>
      {failed && (
        <p role="alert" className="text-sm text-[var(--mw-danger)]">
          {t('failed')}
        </p>
      )}
    </form>
  );
}
