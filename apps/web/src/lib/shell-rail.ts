'use client';

import { usePersistedFlag } from './persisted-flag';

/** `localStorage` key of the left rail of the app shell (open by default). */
export const RAIL_KEY = 'mw.shell.rail';
/** Id of the rail `<nav>`, for the `aria-controls` of its toggle. */
export const RAIL_ID = 'shell-rail';

/** Whether the left rail shows. The shell, its toggle in the top bar and the mini player all follow the same flag. */
export function useRailOpen(): [boolean, (open: boolean) => void] {
  return usePersistedFlag(RAIL_KEY, true);
}
