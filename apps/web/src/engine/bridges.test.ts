import { describe, expect, it } from 'vitest';
import { bridgeBuilt } from './bridges';

const notes = Array.from({ length: 200 }, (_, i) => i * 0.5);

describe('bridgeBuilt', () => {
  it('is nothing before the first notes and everything at the end', () => {
    expect(bridgeBuilt(notes, 0)).toBe(0);
    expect(bridgeBuilt(notes, 99)).toBe(1);
  });
  it('only grows with time', () => {
    let last = 0;
    for (let t = 0; t <= 100; t += 0.1) {
      const f = bridgeBuilt(notes, t);
      expect(f).toBeGreaterThanOrEqual(last - 1e-9);
      last = f;
    }
  });
  it('is finished by three quarters of the notes', () => {
    expect(bridgeBuilt(notes, notes[Math.floor(200 * 0.75) + 2]!)).toBe(1);
  });
  it('treats a song without notes as built', () => {
    expect(bridgeBuilt([], 3)).toBe(1);
  });
  it('is pure', () => {
    expect(bridgeBuilt(notes, 33.3)).toBe(bridgeBuilt([...notes].reverse(), 33.3));
  });
});
