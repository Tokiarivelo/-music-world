import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModelBlock } from '@/xr/shapes/model-bake';
import { ModelSettings } from './ModelSettings';

afterEach(cleanup);
const BLOCK: ModelBlock = { file: 'elephant', forward: 'x', flip: false, scale: 1, rotation: { x: 0, y: 0, z: 0 }, tint: null, overrides: {}, morphs: {} };

describe('ModelSettings (13-authored-models 2.3)', () => {
  it('writes scale, rotation and tint into the block', () => {
    const onChange = vi.fn();
    render(<ModelSettings block={BLOCK} morphNames={[]} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/Model scale/), { target: { value: '2' } });
    expect((onChange.mock.calls[0]![0] as ModelBlock).scale).toBe(2);
    fireEvent.change(screen.getByLabelText(/Turn Y/), { target: { value: '90' } });
    expect((onChange.mock.calls[1]![0] as ModelBlock).rotation.y).toBe(90);
    fireEvent.change(screen.getByLabelText(/Tint/), { target: { value: '#ff0000' } });
    expect((onChange.mock.calls[2]![0] as ModelBlock).tint).toBe('#ff0000');
  });

  it('shows one slider per shape key, drops a key set back to 0, and resets everything', () => {
    const onChange = vi.fn();
    const block = { ...BLOCK, scale: 2, morphs: { gros: 0.5 } };
    render(<ModelSettings block={block} morphNames={['gros', 'haut']} onChange={onChange} />);
    expect(screen.getAllByRole('slider').length).toBe(2 + 3 + 1 - 1 + 1); // scale, 3 turns, 2 shape keys
    fireEvent.change(screen.getByLabelText(/haut/), { target: { value: '1' } });
    expect((onChange.mock.calls[0]![0] as ModelBlock).morphs).toEqual({ gros: 0.5, haut: 1 });
    fireEvent.change(screen.getByLabelText(/gros/), { target: { value: '0' } });
    expect((onChange.mock.calls[1]![0] as ModelBlock).morphs).toEqual({});
    fireEvent.click(screen.getByRole('button', { name: 'Reset the model settings' }));
    expect(onChange.mock.calls[2]![0]).toMatchObject({ scale: 1, tint: null, morphs: {} });
  });

  it('has no shape key section for a model without shape keys', () => {
    render(<ModelSettings block={BLOCK} morphNames={[]} onChange={() => undefined} />);
    expect(screen.queryByText('Shape keys')).toBeNull();
  });
});

describe('ModelSettings anchors (13-authored-models 2.4)', () => {
  it('lists the anchors of the file', () => {
    render(<ModelSettings block={BLOCK} morphNames={[]} anchorNames={['trunk_tip', 'door']} onChange={() => undefined} />);
    expect(screen.getByText(/trunk_tip, door/)).toBeTruthy();
  });
});
