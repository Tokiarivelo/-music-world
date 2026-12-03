import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { LOCALE_DIR } from '@/i18n/config';
import { getLocale, getT } from '@/i18n/server';
import { PlayerProvider } from '@/features/player';
import { EffectsRoot, ThemeProvider } from '@/features/theme';
import { getTheme } from '@/lib/theme-server';
import { ScrollbarAutoHide } from './ScrollbarAutoHide';
import './globals.css';

/** `viewport-fit=cover`: the world draws under the notch and home bar; overlays use the safe-area insets. */
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT('common');
  return { title: t('appName'), description: t('description') };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
  return (
    <html data-theme={theme} dir={LOCALE_DIR[locale]} lang={locale}>
      <body className="min-h-dvh antialiased">
        <ScrollbarAutoHide />
        <I18nProvider locale={locale}>
          <ThemeProvider theme={theme}>
            <EffectsRoot />
            <PlayerProvider>{children}</PlayerProvider>
          </ThemeProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
