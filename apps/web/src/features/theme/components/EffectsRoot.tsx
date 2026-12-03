'use client';

import { useEffect } from 'react';
import { useEffectsPrefs } from '../store/effects.store';

/** Mirrors "Reduce effects" on `<html data-reduce-effects>`, which `globals.css` uses to stop animation and blur. */
export function EffectsRoot() {
  const reduced = useEffectsPrefs((s) => s.reduced);
  useEffect(() => {
    if (reduced) document.documentElement.dataset.reduceEffects = 'true';
    else delete document.documentElement.dataset.reduceEffects;
  }, [reduced]);
  return null;
}
