import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ParamDef } from '../lib/param-schema';
import { ParamControls } from './ParamControls';

afterEach(cleanup);
const DEFS: ParamDef[] = [
  { name: 'width', label: 'Width', type: 'number', min: 1, max: 10, step: 0.5, default: 4 },
  { name: 'lanes', label: 'Lanes', type: 'integer', min: 1, max: 6, step: 1, default: 2 },
];

describe('ParamControls (13-authored-models 8.1)', () => {
  it('draws one slider per parameter and writes only changed values', () => {
    const onChange = vi.fn();
    render(<ParamControls title="Road" defs={DEFS} values={{}} resetLabel="Reset" onChange={onChange} />);
    expect(screen.getAllByRole('slider')).toHaveLength(2);
    fireEvent.change(screen.getByLabelText(/Width/), { target: { value: '7' } });
    expect(onChange).toHaveBeenCalledWith({ width: 7 });
  });
  it('resets to an empty object', () => {
    const onChange = vi.fn();
    render(<ParamControls title="Road" defs={DEFS} values={{ lanes: 3 }} resetLabel="Reset" onChange={onChange} />);
    fireEvent.click(screen.getByText('Reset'));
    expect(onChange).toHaveBeenCalledWith({});
  });
});
