import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { RAIL_KEY, useRailOpen } from '@/lib/shell-rail';
import { ShellNav } from './ShellNav';

vi.mock('next/navigation', () => ({ usePathname: () => '/editor' }));
vi.mock('@/features/auth', () => ({ useSession: () => ({ moderator: false }) }));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function Setter({ open }: { open: boolean }) {
  const [, set] = useRailOpen();
  return (
    <button type="button" onClick={() => set(open)}>
      set-{String(open)}
    </button>
  );
}

describe('ShellNav', () => {
  it('has one Create entry and no separate Maps entry', () => {
    render(
      <I18nProvider locale="en">
        <ShellNav placement="tabs" />
      </I18nProvider>,
    );
    expect(screen.getByRole('link', { name: 'Create' }).getAttribute('href')).toBe('/editor');
    expect(screen.queryByRole('link', { name: 'Maps' })).toBeNull();
  });

  it('the rail follows the persisted flag; the phone tab bar always stays', () => {
    window.localStorage.setItem(RAIL_KEY, '0');
    render(
      <I18nProvider locale="en">
        <ShellNav placement="rail" />
        <ShellNav placement="tabs" />
        <Setter open />
      </I18nProvider>,
    );
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    act(() => screen.getByText('set-true').click());
    expect(screen.getAllByRole('navigation')).toHaveLength(2);
  });
});
