import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModelBlock } from '@/xr/shapes/model-bake';
import { ModelInspector } from './ModelInspector';

afterEach(cleanup);
const BLOCK: ModelBlock = { file: 'elephant', forward: 'x', flip: false, scale: 1, rotation: { x: 0, y: 0, z: 0 }, tint: null, overrides: {}, morphs: {} };

describe('ModelInspector', () => {
  it('asks for a selection first', () => {
    render(<ModelInspector block={BLOCK} selection={[]} materials={{}} onChange={() => undefined} />);
    expect(screen.getByText(/Click a part of the model/)).toBeTruthy();
  });

  it('sets a colour role on every selected part, and a hex colour', () => {
    const onChange = vi.fn();
    render(<ModelInspector block={BLOCK} selection={['body', 'trunk']} materials={{ trunk: 'mw:primary' }} onChange={onChange} />);
    expect(screen.getByText(/Follows the palette/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Colour role'), { target: { value: 'accent' } });
    const out = onChange.mock.calls[0]![0] as ModelBlock;
    expect(out.overrides.body!.colorRole).toBe('accent');
    expect(out.overrides.trunk!.colorRole).toBe('accent');
    fireEvent.change(screen.getByLabelText('Colour (hex)'), { target: { value: '#ff0000' } });
    expect((onChange.mock.calls[1]![0] as ModelBlock).overrides.trunk!.color).toBe('#ff0000');
  });

  it('resets only the selected part', () => {
    const onChange = vi.fn();
    const block = { ...BLOCK, overrides: { body: { hidden: false, scale: 2 }, tail: { hidden: true } } } as unknown as ModelBlock;
    render(<ModelInspector block={block} selection={['body']} materials={{}} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset part' }));
    expect(Object.keys((onChange.mock.calls[0]![0] as ModelBlock).overrides)).toEqual(['tail']);
  });
});
