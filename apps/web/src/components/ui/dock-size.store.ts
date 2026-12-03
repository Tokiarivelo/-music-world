'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Width range of a right dock (design system § Layout). */
export const DOCK_MIN = 280;
export const DOCK_MAX = 480;
export const DOCK_DEFAULT = 340;
export const DOCK_STEP = 16;

export type DockWorkspace = 'player' | 'store';

const noStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
export const clampDock = (width: number): number => Math.round(Math.min(DOCK_MAX, Math.max(DOCK_MIN, Number.isFinite(width) ? width : DOCK_DEFAULT)));

/** Width of the right dock of each workspace, kept in this browser (`mw.dock.v1`). */
export const useDockSize = create<{ widths: Partial<Record<DockWorkspace, number>>; setWidth(workspace: DockWorkspace, width: number): void }>()(
  persist(
    (set) => ({
      widths: {},
      setWidth: (workspace, width) => set((s) => ({ widths: { ...s.widths, [workspace]: clampDock(width) } })),
    }),
    {
      name: 'mw.dock.v1',
      storage: createJSONStorage(() => (typeof window === 'undefined' ? noStorage : window.localStorage)),
      version: 1,
    },
  ),
);
