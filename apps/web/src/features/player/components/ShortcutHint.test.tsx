import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { ShortcutHint } from './ShortcutHint';
import { StaffLoader } from '@/components/ui';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const wrap = (node: React.ReactNode) => render(<I18nProvider locale="en">{node}</I18nProvider>);

describe('ShortcutHint and StaffLoader', () => {
  it('shows the ? hint above the keyboard button on the first visit only; the button opens the sheet', () => {
    const onOpen = vi.fn();
    wrap(<ShortcutHint onOpen={onOpen} />);
    expect(screen.getByRole('note').textContent).toContain('for every keyboard shortcut');
    fireEvent.click(screen.getByRole('button', { name: 'Hide this hint' }));
    expect(screen.queryByRole('note')).toBeNull();
    cleanup();
    wrap(<ShortcutHint onOpen={onOpen} />);
    expect(screen.queryByRole('note')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Keyboard shortcuts (?)' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('the loader is a polite status with its text, the staff drawing is decorative', () => {
    const { container } = wrap(<StaffLoader label="The ghost is tuning the demo world…" />);
    expect(screen.getByRole('status').textContent).toContain('The ghost is tuning the demo world');
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelectorAll('line')).toHaveLength(5);
  });
});
