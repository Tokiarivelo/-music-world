'use client';

import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { clampDock, DOCK_DEFAULT, DOCK_MAX, DOCK_MIN, DOCK_STEP, useDockSize, type DockWorkspace } from './dock-size.store';
import { FOCUS_RING } from './ui.consts';

/** Width of the right dock of a workspace (persisted), for its `style={{ width }}`. */
export function useDockWidth(workspace: DockWorkspace): number {
  return useDockSize((s) => s.widths[workspace] ?? DOCK_DEFAULT);
}

/**
 * The left edge of a right dock: drag to resize (280–480 px), or focus it and use ←/→ (Home / End for the bounds).
 * A `separator` with its value, so assistive technology reads the width.
 */
export function ResizeHandle({ workspace, label }: { workspace: DockWorkspace; label: string }) {
  const width = useDockWidth(workspace);
  const setWidth = useDockSize((s) => s.setWidth);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    drag.current = { x: event.clientX, width };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    if (!drag.current) return;
    // The dock is on the right: moving the edge left makes it wider.
    setWidth(workspace, drag.current.width + (drag.current.x - event.clientX));
  };
  const onPointerUp = (): void => {
    drag.current = null;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const next =
      event.key === 'ArrowLeft' ? width + DOCK_STEP : event.key === 'ArrowRight' ? width - DOCK_STEP : event.key === 'Home' ? DOCK_MIN : event.key === 'End' ? DOCK_MAX : null;
    if (next === null) return;
    event.preventDefault();
    setWidth(workspace, clampDock(next));
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={DOCK_MIN}
      aria-valuemax={DOCK_MAX}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      className={`absolute inset-y-0 -left-1 z-10 hidden w-2 cursor-col-resize touch-none rounded-full hover:bg-[var(--mw-primary)]/40 sm:block ${FOCUS_RING}`}
    />
  );
}
