import type { ReactNode } from 'react';

/** 24 px grid, filled or stroked paths. Add a name here, never an inline `<svg>` in a feature. */
const PATHS = {
  play: <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill="currentColor" />,
  pause: <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />,
  prev: <path d="M6 5h2v14H6zM19 5.7v12.6a.7.7 0 0 1-1.1.6L9.5 12.6a.7.7 0 0 1 0-1.2l8.4-6.3a.7.7 0 0 1 1.1.6Z" fill="currentColor" />,
  next: <path d="M16 5h2v14h-2zM5 5.7v12.6a.7.7 0 0 0 1.1.6l8.4-6.3a.7.7 0 0 0 0-1.2L6.1 5.1A.7.7 0 0 0 5 5.7Z" fill="currentColor" />,
  volume: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Zm11 .5a3.5 3.5 0 0 1 0 4m2-6.5a7 7 0 0 1 0 9" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />,
  search: <path d="m20 20-4.2-4.2M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
  plus: <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
  close: <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  library: <path d="M5 4v16M10 4v16M15 5.5l4.5 1.2-3.5 13.3L11.5 18.8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />,
  store: <path d="M4 9.5 5.5 4h13L20 9.5M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12.5V20h13v-7.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />,
  create: <path d="m4 20 1-4.5L16.5 4a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L8.5 19 4 20Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

/** Decorative icon (`aria-hidden`): the control that holds it carries the accessible name. Inherits `currentColor`. */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={size} height={size}>
      {PATHS[name]}
    </svg>
  );
}
