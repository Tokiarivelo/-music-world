import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useEndOfRun } from './use-end-of-run';

describe('useEndOfRun', () => {
  it('fires once per run and does not loop when a restart leaves the stale end time behind', () => {
    const onEnded = vi.fn();
    const { rerender } = renderHook(({ run, time }) => useEndOfRun({ run, duration: 10 }, time, onEnded), { initialProps: { run: 1, time: 5 } });
    rerender({ run: 1, time: 10 });
    expect(onEnded).toHaveBeenCalledTimes(1);
    rerender({ run: 2, time: 10 }); // restart: the run counter moved, the time did not yet
    expect(onEnded).toHaveBeenCalledTimes(1);
    rerender({ run: 2, time: 0.5 });
    rerender({ run: 2, time: 10 });
    expect(onEnded).toHaveBeenCalledTimes(2);
  });
});
