'use client';

import { PreviewPlayback } from '@/features/player';
import type { NavMode, ObjectDrop, ZoneHighlight } from '@/features/world-view';
import { PREVIEW_DEBOUNCE_MS } from '../consts/ui.consts';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import type { DraftState } from '../interfaces/template-editor.types';

interface WorldPreviewProps {
  state: Pick<DraftState, 'lastValid'>;
  projectId: string | null;
  /** Navigation offered in the world dock; the editor keeps Explore and Walk (no vehicles). */
  navModes?: readonly NavMode[];
  /** An object card dropped on the world. */
  onObjectDrop?: (drop: ObjectDrop) => void;
  /** A zone outlined on the ground (the zone card the user points at). */
  highlightZone?: ZoneHighlight | null;
}

/** The world of the demo song (or the chosen project) with the last **valid** draft, debounced; audio and time are untouched. */
export function WorldPreview({ state, projectId, navModes, onObjectDrop, highlightZone }: WorldPreviewProps) {
  const template = useDebouncedValue(state.lastValid, PREVIEW_DEBOUNCE_MS);
  return <PreviewPlayback template={template} projectId={projectId} navModes={navModes} onObjectDrop={onObjectDrop} highlightZone={highlightZone} />;
}
