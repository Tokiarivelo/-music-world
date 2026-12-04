'use client';

import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The stored flag (`'1'` / `'0'`), or `fallback` when nothing valid is stored or storage is blocked. */
export function readFlag(key: string, fallback: boolean): boolean {
  try {
    const raw = storage()?.getItem(key);
    return raw === '1' ? true : raw === '0' ? false : fallback;
  } catch {
    return fallback;
  }
}

function writeFlag(key: string, value: boolean): void {
  try {
    storage()?.setItem(key, value ? '1' : '0');
  } catch {
    // blocked storage: the flag still works for this page
  }
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
};

/**
 * A boolean kept in `localStorage` (panel open / closed). The server render and the first client render use `fallback`,
 * then the stored value is read, so hydration never mismatches. Every component reading the same key stays in sync.
 */
export function usePersistedFlag(key: string, fallback: boolean): [boolean, (value: boolean) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => readFlag(key, fallback),
    () => fallback,
  );
  const set = useCallback((next: boolean) => writeFlag(key, next), [key]);
  return [value, set];
}
