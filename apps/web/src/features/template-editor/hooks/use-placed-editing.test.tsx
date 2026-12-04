import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { placedOf, placeObject, updatePlaced } from '@/features/map-creator';
import { NEON_NOCTURNE } from '@/templates/default';
import { setName } from '../lib/editor-model';
import { createDraftStore } from '../store/template-draft.store';
import { usePlacedEditing } from './use-placed-editing';

describe('usePlacedEditing', () => {
  it('undoes and redoes placed objects only, not other edits', () => {
    const store = createDraftStore(NEON_NOCTURNE);
    const { result } = renderHook(() => usePlacedEditing(store));
    act(() => result.current.apply((t) => placeObject(t, 'tree', 1, 1).template));
    act(() => store.update((d) => setName(d, 'Renamed')));
    act(() => result.current.apply((t) => updatePlaced(t, placedOf(t)[0]!.id, { x: 5 })));
    expect(result.current.canUndo).toBe(true);
    act(() => result.current.undo());
    expect(placedOf(store.getState().draft)[0]!.x).toBe(1);
    expect(store.getState().draft.name).toBe('Renamed');
    act(() => result.current.undo());
    expect(placedOf(store.getState().draft)).toHaveLength(0);
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.redo());
    expect(placedOf(store.getState().draft)).toHaveLength(1);
    expect(result.current.canRedo).toBe(true);
  });

  it('does not record a change that leaves the list as it was', () => {
    const store = createDraftStore(NEON_NOCTURNE);
    const { result } = renderHook(() => usePlacedEditing(store));
    act(() => result.current.apply((t) => t));
    expect(result.current.canUndo).toBe(false);
  });
});
