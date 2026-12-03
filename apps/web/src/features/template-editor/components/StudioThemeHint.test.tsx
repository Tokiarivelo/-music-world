import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '@/features/theme';
import { I18nProvider } from '@/i18n';
import { StudioThemeHint } from './StudioThemeHint';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

const renderHint = (theme: 'neon' | 'studio' = 'neon') =>
  render(
    <I18nProvider locale="en">
      <ThemeProvider theme={theme}>
        <StudioThemeHint />
      </ThemeProvider>
    </I18nProvider>,
  );

describe('StudioThemeHint', () => {
  it('offers Studio once: choosing it switches the theme and hides the hint for good', () => {
    renderHint();
    fireEvent.click(screen.getByRole('button', { name: 'Use Studio' }));
    expect(document.documentElement.dataset.theme).toBe('studio');
    expect(screen.queryByRole('note')).toBeNull();
    cleanup();
    renderHint();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('is not shown in the Studio theme, and "Not now" is remembered', () => {
    renderHint('studio');
    expect(screen.queryByRole('note')).toBeNull();
    cleanup();
    renderHint();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('note')).toBeNull();
    expect(window.localStorage.getItem('mw.studioHint.v1')).toBe('1');
  });
});
