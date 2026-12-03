'use client';

import { useCallback, useEffect } from 'react';
import { useWorldToolsSlot } from '../store/world-tools-slot.store';

/** While mounted, the world's colour and layer panels never float (the player's side panel holds them). */
export function useDockedWorldTools(): void {
  const setDocked = useWorldToolsSlot((s) => s.setDocked);
  useEffect(() => {
    setDocked(true);
    return () => setDocked(false);
  }, [setDocked]);
}

/** Mount point of the world's colour and layer panels (the player's World tab). */
export function WorldToolsSlot() {
  const setSlot = useWorldToolsSlot((s) => s.setSlot);
  const ref = useCallback((el: HTMLDivElement | null) => setSlot(el), [setSlot]);
  return <div ref={ref} className="space-y-4" />;
}
