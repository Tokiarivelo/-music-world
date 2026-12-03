import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useWorldToolsSlot } from '../store/world-tools-slot.store';
import { useDockedWorldTools, WorldToolsSlot } from './WorldToolsSlot';

afterEach(cleanup);

function Dock({ withTab }: { withTab: boolean }) {
  useDockedWorldTools();
  return withTab ? <WorldToolsSlot /> : null;
}

describe('WorldToolsSlot', () => {
  it('registers the World tab element and marks the tools as docked while the panel exists', () => {
    const view = render(<Dock withTab={false} />);
    expect(useWorldToolsSlot.getState()).toMatchObject({ docked: true, slot: null });
    view.rerender(<Dock withTab />);
    expect(useWorldToolsSlot.getState().slot).toBeInstanceOf(HTMLDivElement);
    view.unmount();
    expect(useWorldToolsSlot.getState()).toMatchObject({ docked: false, slot: null });
  });
});
