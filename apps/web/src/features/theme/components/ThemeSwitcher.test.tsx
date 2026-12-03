import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '@/i18n';
import { THEME_COOKIE } from '@/lib/theme';
import { ThemeProvider } from './ThemeProvider';
import { ThemeSwitcher } from './ThemeSwitcher';

afterEach(() => {
  cleanup();
  document.cookie = `${THEME_COOKIE}=; max-age=0; path=/`;
  delete document.documentElement.dataset.theme;
});

function renderSwitcher(locale: 'en' | 'fr' = 'en') {
  return render(
    <I18nProvider locale={locale}>
      <ThemeProvider theme="neon">
        <ThemeSwitcher />
      </ThemeProvider>
    </I18nProvider>,
  );
}

describe('ThemeSwitcher', () => {
  it('offers the three themes with the current one checked', () => {
    renderSwitcher();
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Neon', 'Kiro', 'Studio']);
    expect(screen.getByRole('radio', { name: 'Neon' }).getAttribute('aria-checked')).toBe('true');
  });

  it('applies the chosen theme to <html> and remembers it in the cookie', () => {
    renderSwitcher();
    fireEvent.click(screen.getByRole('radio', { name: 'Kiro' }));
    expect(document.documentElement.dataset.theme).toBe('kiro');
    expect(document.cookie).toContain(`${THEME_COOKIE}=kiro`);
    expect(screen.getByRole('radio', { name: 'Kiro' }).getAttribute('aria-checked')).toBe('true');
  });

  it('is translated', () => {
    renderSwitcher('fr');
    expect(screen.getByRole('radiogroup', { name: 'Thème' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Néon' })).toBeTruthy();
  });
});
