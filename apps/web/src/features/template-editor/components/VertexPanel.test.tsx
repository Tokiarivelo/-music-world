import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_VERTEX_SETTINGS } from '../lib/vertex-edit';
import { VertexPanel } from './VertexPanel';

afterEach(cleanup);

describe('VertexPanel (13-authored-models 7.2)', () => {
  it('only offers the tool until it is switched on', () => {
    const onToggle = vi.fn();
    render(<VertexPanel active={false} settings={DEFAULT_VERTEX_SETTINGS} selectedCount={0} onToggle={onToggle} onSettings={() => undefined} onClear={() => undefined} />);
    expect(screen.queryByRole('slider')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Edit vertices' }));
    expect(onToggle).toHaveBeenCalled();
  });

  it('writes reach, fade and the mirror, and clears the selection', () => {
    const onSettings = vi.fn();
    const onClear = vi.fn();
    render(<VertexPanel active settings={DEFAULT_VERTEX_SETTINGS} selectedCount={2} onToggle={() => undefined} onSettings={onSettings} onClear={onClear} />);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '0.5' } });
    expect(onSettings).toHaveBeenLastCalledWith({ ...DEFAULT_VERTEX_SETTINGS, radius: 0.5 });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'linear' } });
    expect(onSettings).toHaveBeenLastCalledWith({ ...DEFAULT_VERTEX_SETTINGS, falloff: 'linear' });
    fireEvent.click(screen.getByRole('checkbox'));
    expect(onSettings).toHaveBeenLastCalledWith({ ...DEFAULT_VERTEX_SETTINGS, symmetry: true });
    fireEvent.click(screen.getByRole('button', { name: 'Deselect all' }));
    expect(onClear).toHaveBeenCalled();
  });

  it('shows the live triangle count and warns when over budget', () => {
    const { rerender } = render(<VertexPanel active settings={DEFAULT_VERTEX_SETTINGS} selectedCount={0} budget={{ meshTriangles: 40, triangles: 60, max: 100, allowed: true }} onToggle={() => undefined} onSettings={() => undefined} onClear={() => undefined} />);
    expect(screen.getByRole('status').textContent).toContain('Mesh 40 triangles, object 60 / 100');
    rerender(<VertexPanel active settings={DEFAULT_VERTEX_SETTINGS} selectedCount={0} budget={{ meshTriangles: 40, triangles: 120, max: 100, allowed: false }} onToggle={() => undefined} onSettings={() => undefined} onClear={() => undefined} />);
    expect(screen.getByRole('status').textContent).toContain('Over budget');
  });
});
