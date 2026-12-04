import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { AccountControl } from './AccountControl';

const session = vi.hoisted(() => ({ value: { status: 'ready', user: null as null | { displayName: string }, moderator: false, signOut: vi.fn() } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/features/auth', () => ({
  useSession: () => session.value,
  SignInForm: ({ compact }: { compact?: boolean }) => <p>{compact ? 'compact sign-in form' : 'sign-in page'}</p>,
}));

afterEach(cleanup);

const renderMenu = () =>
  render(
    <I18nProvider locale="en">
      <AccountControl />
    </I18nProvider>,
  );

describe('AccountControl', () => {
  it('guest: settings in the menu, sign in opens a dialog that keeps the guest choice', () => {
    session.value = { ...session.value, user: null };
    renderMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Account and settings' }));
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Language' })).toBeNull(); // the language switch lives in the top bar
    expect(screen.getByRole('switch', { name: 'Reduce effects' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    const dialog = screen.getByRole('dialog', { name: 'Sign in' });
    expect(dialog.textContent).toContain('compact sign-in form');
    fireEvent.click(screen.getByRole('button', { name: 'Continue as a guest' }));
    expect(screen.queryByRole('dialog', { name: 'Sign in' })).toBeNull();
  });

  it('signed in: initial on the button, name and sign out in the menu, Escape closes it', () => {
    const signOut = vi.fn();
    session.value = { ...session.value, user: { displayName: 'ada' }, signOut };
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'Account and settings' });
    expect(trigger.textContent).toBe('A');
    fireEvent.click(trigger);
    expect(screen.getByText('Signed in as ada')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('Signed in as ada')).toBeNull();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
