import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DOCK_DEFAULT, DOCK_MAX, DOCK_MIN, useDockSize } from './dock-size.store';
import { ResizeHandle } from './ResizeHandle';

beforeEach(() => useDockSize.setState({ widths: {} }));
afterEach(cleanup);

describe('ResizeHandle', () => {
  it('is a separator with the width, moved by the keyboard within the bounds, per workspace', () => {
    render(<ResizeHandle workspace="player" label="Resize the side panel" />);
    const handle = screen.getByRole('separator', { name: 'Resize the side panel' });
    expect(handle.getAttribute('aria-valuenow')).toBe(String(DOCK_DEFAULT));
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(useDockSize.getState().widths.player).toBe(DOCK_DEFAULT + 16);
    fireEvent.keyDown(handle, { key: 'End' });
    expect(useDockSize.getState().widths.player).toBe(DOCK_MAX);
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(useDockSize.getState().widths.player).toBe(DOCK_MAX);
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(useDockSize.getState().widths.player).toBe(DOCK_MIN);
    expect(useDockSize.getState().widths.store).toBeUndefined();
  });

  it('a drag to the left widens the dock', () => {
    render(<ResizeHandle workspace="store" label="Resize" />);
    const handle = screen.getByRole('separator');
    fireEvent.pointerDown(handle, { clientX: 500, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 440, pointerId: 1 });
    fireEvent.pointerUp(handle, { pointerId: 1 });
    expect(useDockSize.getState().widths.store).toBe(DOCK_DEFAULT + 60);
    fireEvent.pointerMove(handle, { clientX: 100, pointerId: 1 });
    expect(useDockSize.getState().widths.store).toBe(DOCK_DEFAULT + 60);
  });
});
