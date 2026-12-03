'use client';

import { useState } from 'react';
import { Button, Drawer, Icon, Popover } from '@/components/ui';
import { SignInForm, useSession } from '@/features/auth';
import { ReduceEffectsSwitch, ThemeSwitcher } from '@/features/theme';
import { LanguageSwitch, useT } from '@/i18n';

/**
 * The account menu of the top bar, for guests and signed-in users: name, theme, language, reduce effects, and
 * sign in (a dialog, guest mode kept visible) or sign out.
 */
export function AccountControl() {
  const t = useT('auth');
  const session = useSession();
  const [signingIn, setSigningIn] = useState(false);
  const user = session.user;
  const initial = user?.displayName.trim().charAt(0).toUpperCase();
  return (
    <>
      <Popover
        label={t('menu')}
        triggerClassName="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--mw-border-strong)] bg-[var(--mw-surface)] text-sm font-semibold hover:bg-[var(--mw-surface-2)]"
        trigger={initial ? <span aria-hidden="true">{initial}</span> : <Icon name="settings" size={18} />}
      >
        {(close) => (
          <div className="flex flex-col gap-2">
            {user ? (
              <p className="truncate px-2 text-sm" title={user.displayName}>
                {t('signedInAs', { name: user.displayName })}
              </p>
            ) : (
              <p className="px-2 text-xs text-[var(--mw-text-muted)]">{t('guestHint')}</p>
            )}
            <div className="border-t border-[var(--mw-border)] pt-2">
              <p className="px-2 pb-1 text-xs text-[var(--mw-text-muted)]">{t('settings')}</p>
              <div className="flex flex-col gap-2 px-2">
                <ThemeSwitcher />
                <LanguageSwitch />
              </div>
              <ReduceEffectsSwitch />
            </div>
            <div className="border-t border-[var(--mw-border)] pt-2">
              {user ? (
                <Button
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    close();
                    session.signOut();
                  }}
                >
                  {t('signOut')}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  className="w-full"
                  onClick={() => {
                    close();
                    setSigningIn(true);
                  }}
                >
                  {t('signIn')}
                </Button>
              )}
            </div>
          </div>
        )}
      </Popover>
      <Drawer open={signingIn} onClose={() => setSigningIn(false)} title={t('dialogTitle')} closeLabel={t('close')}>
        {signingIn && (
          <div className="flex flex-col gap-4">
            <SignInForm compact />
            <Button variant="ghost" onClick={() => setSigningIn(false)}>
              {t('guest')}
            </Button>
          </div>
        )}
      </Drawer>
    </>
  );
}
