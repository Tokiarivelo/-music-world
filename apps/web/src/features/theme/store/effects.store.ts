'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const EFFECTS_STORAGE_KEY = 'mw.effects.v1';

const noStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };

/** "Reduce effects" (account menu): no animation, no blur in the interface; kept in this browser. */
export const useEffectsPrefs = create<{ reduced: boolean; setReduced(reduced: boolean): void }>()(
  persist((set) => ({ reduced: false, setReduced: (reduced) => set({ reduced }) }), {
    name: EFFECTS_STORAGE_KEY,
    storage: createJSONStorage(() => (typeof window === 'undefined' ? noStorage : window.localStorage)),
    version: 1,
  }),
);
