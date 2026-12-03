'use client';

import { create } from 'zustand';

/** How long a success toast stays (an error stays until it is closed). */
export const TOAST_MS = 4000;

export interface ToastItem {
  id: number;
  /** Already translated text. */
  text: string;
  tone: 'status' | 'error';
}

let nextId = 1;

/** Transient messages shown above the dock (`ToastHost`); any component can push one with `toast(text)`. */
export const useToasts = create<{ items: readonly ToastItem[]; push(text: string, tone?: ToastItem['tone']): void; dismiss(id: number): void }>()((set) => ({
  items: [],
  push: (text, tone = 'status') => set((s) => ({ items: [...s.items.slice(-2), { id: nextId++, text, tone }] })),
  dismiss: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
}));

export const toast = (text: string, tone: ToastItem['tone'] = 'status'): void => useToasts.getState().push(text, tone);
