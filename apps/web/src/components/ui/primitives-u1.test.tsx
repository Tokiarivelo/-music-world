import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatTimecode, Timecode } from './Timecode';
import { toast, useToasts } from './toast.store';
import { ToastHost } from './ToastHost';
import { Tooltip, TOOLTIP_DELAY_MS } from './Tooltip';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  useToasts.setState({ items: [] });
});

describe('Timecode', () => {
  it('prints m:ss in tabular figures, with an optional spoken label', () => {
    expect(formatTimecode(125.9)).toBe('2:05');
    expect(formatTimecode(-4)).toBe('0:00');
    expect(formatTimecode(Number.NaN)).toBe('0:00');
    render(<Timecode seconds={65} label="1 minute 5 seconds" />);
    const el = screen.getByLabelText('1 minute 5 seconds');
    expect(el.textContent).toBe('1:05');
    expect(el.className).toContain('tabular-nums');
  });
});

describe('Tooltip', () => {
  it('shows after the hover delay, describes the control, hides on leave and Escape', () => {
    render(
      <Tooltip text="Library">
        <button type="button">L</button>
      </Tooltip>,
    );
    const wrapper = screen.getByRole('button').parentElement!;
    fireEvent.pointerEnter(wrapper);
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => vi.advanceTimersByTime(TOOLTIP_DELAY_MS));
    expect(screen.getByRole('tooltip').textContent).toBe('Library');
    expect(wrapper.getAttribute('aria-describedby')).toBe(screen.getByRole('tooltip').id);
    fireEvent.keyDown(wrapper, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('renders the child alone when disabled', () => {
    render(
      <Tooltip text="Library" enabled={false}>
        <button type="button">L</button>
      </Tooltip>,
    );
    expect(screen.getByRole('button').parentElement?.tagName).not.toBe('SPAN');
  });
});

describe('Toast', () => {
  it('a status toast goes away after a few seconds, an error stays until closed', () => {
    render(<ToastHost closeLabel="Close" />);
    act(() => {
      toast('Saved');
      toast('Failed', 'error');
    });
    expect(screen.getByRole('status').textContent).toContain('Saved');
    expect(screen.getByRole('alert').textContent).toContain('Failed');
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
