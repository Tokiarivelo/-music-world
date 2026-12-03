'use client';

import { useSyncExternalStore } from 'react';
import { useEffectsPrefs } from '../store/effects.store';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(listener: () => void): () => void {
  if (typeof matchMedia !== 'function') return () => undefined;
  const media = matchMedia(QUERY);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

const systemPrefers = (): boolean => typeof matchMedia === 'function' && matchMedia(QUERY).matches;

/** True when the system asks for less motion or the user turned on "Reduce effects". */
export function useReducedMotion(): boolean {
  const system = useSyncExternalStore(subscribe, systemPrefers, () => false);
  const reduced = useEffectsPrefs((s) => s.reduced);
  return system || reduced;
}
