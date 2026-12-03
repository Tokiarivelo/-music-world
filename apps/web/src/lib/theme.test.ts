import { describe, expect, it } from 'vitest';
import { isTheme, resolveTheme, THEMES } from './theme';

describe('resolveTheme', () => {
  it('accepts every known theme', () => {
    for (const theme of THEMES) expect(resolveTheme(theme)).toBe(theme);
  });

  it('falls back to the default theme for a missing or unknown value', () => {
    expect(resolveTheme(undefined)).toBe('neon');
    expect(resolveTheme(null)).toBe('neon');
    expect(resolveTheme('light')).toBe('neon');
    expect(resolveTheme('')).toBe('neon');
  });

  it('isTheme narrows only known names', () => {
    expect(isTheme('kiro')).toBe(true);
    expect(isTheme('Kiro')).toBe(false);
    expect(isTheme(3)).toBe(false);
  });
});
