'use client';

import { useContext } from 'react';
import { ThemeContext, type ThemeContextValue } from '../components/ThemeProvider';

/** The current theme and its setter (outside a provider: the default theme and a no-op setter). */
export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
