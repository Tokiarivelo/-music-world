'use client';

import { useCallback, useState } from 'react';
import { placedOf, withPlaced, type PlacedObject } from '@/features/map-creator';
import type { Template } from '@/templates/generated';
import type { DraftStore } from '../store/template-draft.store';

type PlacedList = readonly PlacedObject[];

interface Stacks {
  readonly past: readonly PlacedList[];
  readonly future: readonly PlacedList[];
}

const EMPTY: Stacks = { past: [], future: [] };
const LIMIT = 100;

export interface PlacedEditing {
  /** One undoable change of the draft that touches the placed objects (a rule, a field, a drop). */
  apply(change: (t: Template) => Template): void;
  undo(): void;
  redo(): void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/**
 * Undo / redo of the objects placed by hand. Only the `layout.placed` list is recorded, so undoing a move never
 * reverts a palette or rule change made in between. A change that leaves the list untouched is not a step.
 */
export function usePlacedEditing(store: DraftStore): PlacedEditing {
  const [stacks, setStacks] = useState<Stacks>(EMPTY);

  const apply = useCallback(
    (change: (t: Template) => Template) => {
      const before = store.getState().draft.layout?.placed;
      store.update(change);
      if (store.getState().draft.layout?.placed !== before) setStacks((s) => ({ past: [...s.past, before ?? []].slice(-LIMIT), future: [] }));
    },
    [store],
  );

  const undo = useCallback(() => {
    const previous = stacks.past.at(-1);
    if (!previous) return;
    const current = placedOf(store.getState().draft);
    store.update((d) => withPlaced(d, previous));
    setStacks({ past: stacks.past.slice(0, -1), future: [current, ...stacks.future] });
  }, [store, stacks]);

  const redo = useCallback(() => {
    const [next, ...rest] = stacks.future;
    if (!next) return;
    const current = placedOf(store.getState().draft);
    store.update((d) => withPlaced(d, next));
    setStacks({ past: [...stacks.past, current], future: rest });
  }, [store, stacks]);

  return { apply, undo, redo, canUndo: stacks.past.length > 0, canRedo: stacks.future.length > 0 };
}
