import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '@/i18n';
import { ShortcutHint } from './ShortcutHint';
import { StaffLoader } from '@/components/ui';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const wrap = (node: React.ReactNode) => render(<I18nProvider locale="en">{node}</I18nProvider>);

describe('ShortcutHint and StaffLoader', () => {
  it('shows the ? hint on the first visit only', () => {
    wrap(<ShortcutHint />);
    expect(screen.getByRole('note').textContent).toContain('for every keyboard shortcut');
    fireEvent.click(screen.getByRole('button', { name: 'Hide this hint' }));
    expect(screen.queryByRole('note')).toBeNull();
    cleanup();
    wrap(<ShortcutHint />);
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('the loader is a polite status with its text, the staff drawing is decorative', () => {
    const { container } = wrap(<StaffLoader label="The ghost is tuning the demo world…" />);
    expect(screen.getByRole('status').textContent).toContain('The ghost is tuning the demo world');
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelectorAll('line')).toHaveLength(5);
  });
});
