'use client';

import { create } from 'zustand';

interface WorldToolsSlotState {
  /** The World tab's element while that tab is shown. */
  slot: HTMLElement | null;
  /** True while a player side panel exists: the tools live only in its World tab, never floating. */
  docked: boolean;
  setSlot(slot: HTMLElement | null): void;
  setDocked(docked: boolean): void;
}

/**
 * Where the world's colour and layer panels go: the player's World tab registers its element; without a player panel
 * (template editor, map creator) the panels float over the world as before.
 */
export const useWorldToolsSlot = create<WorldToolsSlotState>()((set) => ({
  slot: null,
  docked: false,
  setSlot: (slot) => set({ slot }),
  setDocked: (docked) => set({ docked }),
}));
