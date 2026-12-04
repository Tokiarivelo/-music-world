'use client';

import { useEffect, useState } from 'react';
import { clearMapDraft, loadMapDraft, saveMapDraft } from '@/features/map-creator';
import type { Template } from '@/templates/generated';
import type { DraftStore } from '../store/template-draft.store';

/** Delay between the last change and the write to the browser. */
export const AUTOSAVE_MS = 400;

export interface StoredDraft {
  readonly template: Template;
  /** Id of the saved server draft this document came from, or null while it was never saved. */
  readonly savedId: string | null;
}

/**
 * The document kept in this browser by the last session. `undefined` until the first client render has read it (so the
 * server render and hydration agree), then the draft or `null`. `discard` forgets it for good.
 */
export function useStoredDraft(): { stored: StoredDraft | null | undefined; discard(): void } {
  const [stored, setStored] = useState<StoredDraft | null | undefined>(undefined);
  // Read once after hydration: reading in the first render would differ from the server render. A live subscription
  // would re-key the editor on every autosave.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- one read of localStorage after mount
  useEffect(() => setStored(loadMapDraft()), []);
  return {
    stored,
    discard: () => {
      clearMapDraft();
      setStored(null);
    },
  };
}

/** Writes the draft to the browser a moment after every change, so a reload or a crash loses nothing. */
export function useDraftAutosave(store: DraftStore): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = store.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const { draft, draftId } = store.getState();
        saveMapDraft(draft, draftId);
      }, AUTOSAVE_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [store]);
}
