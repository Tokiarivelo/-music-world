import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { TopBar } from './TopBar';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('./AccountControl', () => ({ AccountControl: () => <button type="button">account</button> }));
vi.mock('@/features/upload', () => ({ useAddSong: (select: (s: { openDrawer(): void }) => unknown) => select({ openDrawer: () => undefined }) }));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const renderBar = () =>
  render(
    <I18nProvider locale="en">
      <TopBar />
    </I18nProvider>,
  );

describe('TopBar', () => {
  it('always shows the language switch in the header', () => {
    renderBar();
    expect(screen.getByRole('banner').contains(screen.getByRole('combobox', { name: 'Language' }))).toBe(true);
  });

  it('toggles the navigation rail, announces its state and remembers it', () => {
    renderBar();
    const toggle = screen.getByRole('button', { name: 'Hide the navigation menu' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-controls')).toBe('shell-rail');
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Show the navigation menu' }).getAttribute('aria-expanded')).toBe('false');
    expect(window.localStorage.getItem('mw.shell.rail')).toBe('0');
  });
});
