import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { chordAt, energyAt, energyPath, sectionAt, timecode } from './timeline';

const sections = [
  { start: 0, end: 10, label: 'intro' as const },
  { start: 10, end: 30, label: 'verse' as const },
  { start: 30, end: 60, label: 'chorus' as const },
];

describe('timeline helpers', () => {
  it('finds the section and the chord at a time', () => {
    expect(sectionAt(sections, 0)?.label).toBe('intro');
    expect(sectionAt(sections, 10)?.label).toBe('verse');
    expect(sectionAt(sections, 60)?.label).toBe('chorus');
    expect(sectionAt(sections, 61)).toBeNull();
    const chords = [
      { time: 1, duration: 2, label: 'C' },
      { time: 5, duration: 2, label: 'Am' },
    ];
    expect(chordAt(chords, 1.5)?.label).toBe('C');
    expect(chordAt(chords, 4)).toBeNull();
    expect(chordAt(chords, 6.9)?.label).toBe('Am');
    expect(chordAt([], 1)).toBeNull();
  });

  it('reads the energy at a time', () => {
    const energy = [
      { time: 0, value: 0.2 },
      { time: 0.1, value: 0.8 },
      { time: 0.2, value: 0.4 },
    ];
    expect(energyAt(energy, -1)).toBe(0);
    expect(energyAt(energy, 0.15)).toBe(0.8);
    expect(energyAt(energy, 9)).toBe(0.4);
    expect(energyAt([], 1)).toBe(0);
  });

  it('prints m:ss', () => {
    expect(timecode(0)).toBe('0:00');
    expect(timecode(125.9)).toBe('2:05');
  });

  it('property: the energy path stays inside its box and has at most the asked number of points', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ time: fc.double({ min: 0, max: 300, noNaN: true }), value: fc.double({ min: 0, max: 1, noNaN: true }) }), { maxLength: 400 }),
        fc.integer({ min: 2, max: 200 }),
        (energy, maxPoints) => {
          const path = energyPath(energy, 300, 1000, 100, maxPoints);
          if (energy.length === 0) {
            expect(path).toBe('');
            return;
          }
          const numbers = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
          for (let i = 0; i < numbers.length; i += 2) {
            expect(numbers[i]!).toBeGreaterThanOrEqual(0);
            expect(numbers[i]!).toBeLessThanOrEqual(1000.01);
            expect(numbers[i + 1]!).toBeGreaterThanOrEqual(0);
            expect(numbers[i + 1]!).toBeLessThanOrEqual(100);
          }
          expect(path.split('L').length - 2).toBeLessThanOrEqual(maxPoints + 1);
        },
      ),
    );
  });
});
