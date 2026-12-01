import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModelBlock } from '@/xr/shapes/model-bake';
import { ModelOutliner } from './ModelOutliner';

afterEach(cleanup);
const BLOCK: ModelBlock = { file: 'elephant', forward: 'x', flip: false, scale: 1, rotation: { x: 0, y: 0, z: 0 }, tint: null, overrides: {}, morphs: {} };

describe('ModelOutliner', () => {
  it('lists the parts and selects one, shift adding to the selection', () => {
    const onSelect = vi.fn();
    render(<ModelOutliner names={['body', 'trunk']} block={BLOCK} selection={['body']} onSelect={onSelect} onChange={() => undefined} />);
    expect(screen.getAllByRole('option')).toHaveLength(2);
    fireEvent.click(screen.getByText('trunk'), { shiftKey: true });
    expect(onSelect).toHaveBeenCalledWith('trunk', true);
  });

  it('hides a part by writing an override, and resets the model', () => {
    const onChange = vi.fn();
    const { rerender } = render(<ModelOutliner names={['body']} block={BLOCK} selection={[]} onSelect={() => undefined} onChange={onChange} />);
    expect((screen.getByRole('button', { name: 'Reset the model' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Hide body' }));
    const hidden = onChange.mock.calls[0]![0] as ModelBlock;
    expect(hidden.overrides.body!.hidden).toBe(true);
    rerender(<ModelOutliner names={['body']} block={hidden} selection={[]} onSelect={() => undefined} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show body' }));
    expect((onChange.mock.calls[1]![0] as ModelBlock).overrides).toEqual({});
    fireEvent.click(screen.getByRole('button', { name: 'Reset the model' }));
    expect((onChange.mock.calls[2]![0] as ModelBlock).overrides).toEqual({});
  });
});
