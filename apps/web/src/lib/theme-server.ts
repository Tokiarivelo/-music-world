import { cookies } from 'next/headers';
import { resolveTheme, THEME_COOKIE, type Theme } from './theme';

/** Theme of the current request (cookie, then the default). Server components only; client code imports `./theme`. */
export async function getTheme(): Promise<Theme> {
  return resolveTheme((await cookies()).get(THEME_COOKIE)?.value);
}
