import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadMapDraft, saveMapDraft } from '@/features/map-creator';
import { NEON_NOCTURNE } from '@/templates/default';
import { setName } from '../lib/editor-model';
import { createDraftStore } from '../store/template-draft.store';
import { AUTOSAVE_MS, useDraftAutosave, useStoredDraft } from './use-browser-draft';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
});

describe('browser draft', () => {
  it('writes the draft after the last change, with the id of the saved copy', () => {
    const store = createDraftStore(NEON_NOCTURNE);
    renderHook(() => useDraftAutosave(store));
    act(() => store.update((d) => setName(d, 'One')));
    act(() => store.update((d) => setName(d, 'Two')));
    expect(loadMapDraft()).toBeNull();
    store.markSaved('row-1');
    act(() => void vi.advanceTimersByTime(AUTOSAVE_MS));
    expect(loadMapDraft()).toMatchObject({ savedId: 'row-1', template: { name: 'Two' } });
  });

  it('reads the stored draft after mount and forgets it on discard', () => {
    saveMapDraft({ ...NEON_NOCTURNE, name: 'Kept' }, 'row-2');
    const { result } = renderHook(() => useStoredDraft());
    expect(result.current.stored).toMatchObject({ savedId: 'row-2', template: { name: 'Kept' } });
    act(() => result.current.discard());
    expect(result.current.stored).toBeNull();
    expect(loadMapDraft()).toBeNull();
  });
});
