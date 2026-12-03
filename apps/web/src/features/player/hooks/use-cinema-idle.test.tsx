import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCinemaIdle } from './use-cinema-idle';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useCinemaIdle', () => {
  it('goes idle after the delay, wakes on a pointer move, never while inactive', () => {
    const hook = renderHook(({ active }) => useCinemaIdle(active, 3000), { initialProps: { active: true } });
    expect(hook.result.current).toBe(false);
    act(() => vi.advanceTimersByTime(3000));
    expect(hook.result.current).toBe(true);
    act(() => {
      window.dispatchEvent(new Event('pointermove'));
    });
    expect(hook.result.current).toBe(false);
    act(() => vi.advanceTimersByTime(2000));
    expect(hook.result.current).toBe(false);
    hook.rerender({ active: false });
    act(() => vi.advanceTimersByTime(5000));
    expect(hook.result.current).toBe(false);
  });
});
