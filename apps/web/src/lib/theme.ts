/** UI themes (design system v2). Dark only; the theme styles the 2D interface, never the 3D world. */
export const THEMES = ['neon', 'kiro', 'studio'] as const;
export type Theme = (typeof THEMES)[number];

export const DEFAULT_THEME: Theme = 'neon';

/** Cookie read by the server so the first paint already has the right theme (no flash). */
export const THEME_COOKIE = 'mw_theme';
export const THEME_COOKIE_MAX_AGE_SEC = 365 * 24 * 60 * 60;

export function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}

/** The theme named by a cookie value, or the default one when it is missing or unknown. */
export function resolveTheme(value: string | undefined | null): Theme {
  return isTheme(value) ? value : DEFAULT_THEME;
}
