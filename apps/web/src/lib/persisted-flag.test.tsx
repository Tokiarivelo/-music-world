import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { readFlag, usePersistedFlag } from './persisted-flag';

function Probe({ id }: { id: string }) {
  const [on, set] = usePersistedFlag('mw.test.flag', true);
  return (
    <button type="button" onClick={() => set(!on)}>
      {id}:{String(on)}
    </button>
  );
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('usePersistedFlag', () => {
  it('starts on the fallback, persists the change and keeps every reader in sync', () => {
    render(
      <>
        <Probe id="a" />
        <Probe id="b" />
      </>,
    );
    expect(screen.getByText('a:true')).toBeTruthy();
    act(() => screen.getByText('a:true').click());
    expect(screen.getByText('a:false')).toBeTruthy();
    expect(screen.getByText('b:false')).toBeTruthy();
    expect(window.localStorage.getItem('mw.test.flag')).toBe('0');
    expect(readFlag('mw.test.flag', true)).toBe(false);
  });

  it('ignores an unexpected stored value', () => {
    window.localStorage.setItem('mw.test.flag', 'maybe');
    expect(readFlag('mw.test.flag', true)).toBe(true);
  });
});
