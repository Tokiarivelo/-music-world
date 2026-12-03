import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '@/i18n';
import { ShortcutSheet } from './ShortcutSheet';

afterEach(cleanup);

describe('ShortcutSheet', () => {
  it('opens with ? and lists the keys, closes with Escape', () => {
    render(
      <I18nProvider locale="en">
        <ShortcutSheet />
      </I18nProvider>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(window, { key: '?', shiftKey: true });
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeTruthy();
    expect(screen.getByText('Play or pause')).toBeTruthy();
    expect(screen.getByText('Space')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
