import type { DragEvent } from 'react';
import { OBJECT_DRAG_TYPE } from '@/features/world-view';

/** Starts the drag of an object card: the world and the plan read `{"kind": …}` under `application/x-mw-object`. */
export function startObjectDrag(event: DragEvent, kind: string): void {
  event.dataTransfer.setData(OBJECT_DRAG_TYPE, JSON.stringify({ kind }));
  event.dataTransfer.effectAllowed = 'copy';
}
