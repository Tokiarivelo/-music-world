import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STOCK_RECIPES } from '@/xr/shapes/stock-recipes';
import type { PartNode } from '../lib/node-model';
import { PartInspector } from './PartInspector';

afterEach(cleanup);
const NODES = STOCK_RECIPES.find((r) => r.name === 'house')!.nodes as PartNode[];

describe('PartInspector', () => {
  it('edits a number, clamped into the schema bounds', () => {
    const onChange = vi.fn();
    render(<PartInspector nodes={NODES} node={NODES[0]!} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Size X'), { target: { value: '9' } });
    const out = onChange.mock.calls[0]![0] as PartNode[];
    expect(out[0]!.size.x).toBe(2);
  });

  it('swaps the primitive', () => {
    const onChange = vi.fn();
    render(<PartInspector nodes={NODES} node={NODES[0]!} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Primitive'), { target: { value: 'cone' } });
    expect((onChange.mock.calls[0]![0] as PartNode[])[0]!.primitive).toBe('cone');
  });

  it('shows the sides only for a sided primitive', () => {
    const cyl = { ...NODES[0]!, primitive: 'cylinder' as const };
    render(<PartInspector nodes={[cyl]} node={cyl} onChange={() => {}} />);
    expect(screen.getByLabelText('Sides')).toBeTruthy();
    cleanup();
    render(<PartInspector nodes={NODES} node={NODES[0]!} onChange={() => {}} />);
    expect(screen.queryByLabelText('Sides')).toBeNull();
  });

  it('edits the rings of a lathe and the top of a loft', () => {
    const onChange = vi.fn();
    const lathe = { ...NODES[0]!, primitive: 'lathe' as const, rings: [{ r: 0.3, y: 0 }, { r: 0.5, y: 0.5 }, { r: 0.2, y: 1 }] };
    render(<PartInspector nodes={[lathe]} node={lathe} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Ring 2 radius'), { target: { value: '0.4' } });
    expect((onChange.mock.calls[0]![0] as PartNode[])[0]!.rings[1]!.r).toBe(0.4);
    fireEvent.click(screen.getByLabelText('Add a ring after 1'));
    expect((onChange.mock.calls[1]![0] as PartNode[])[0]!.rings).toHaveLength(4);
    cleanup();
    const loft = { ...NODES[0]!, primitive: 'loft' as const, loft: { x: 0.6, z: 0.6, dx: 0, dz: 0 } };
    render(<PartInspector nodes={[loft]} node={loft} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Top width'), { target: { value: '9' } });
    expect((onChange.mock.calls[2]![0] as PartNode[])[0]!.loft.x).toBe(2);
  });
});
