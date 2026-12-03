import type { Analysis } from '@/templates/generated';

export type TimelineSection = Pick<Analysis['sections'][number], 'start' | 'end' | 'label'>;
export type TimelineEnergy = Pick<Analysis['energy'][number], 'time' | 'value'>;
export type TimelineChord = Pick<Analysis['chords'][number], 'time' | 'duration' | 'label'>;

/** Points drawn for the energy lane, whatever the song length (10 Hz × 5 min would be 3000). */
export const ENERGY_POINTS = 160;

/**
 * SVG path of the energy lane in a `width × height` box: x = time, y = energy (0 at the bottom). The curve is reduced
 * to at most `maxPoints` by keeping the loudest sample of each slot, so peaks stay visible.
 */
export function energyPath(
  energy: readonly TimelineEnergy[],
  duration: number,
  width: number,
  height: number,
  maxPoints = ENERGY_POINTS,
): string {
  if (energy.length === 0 || duration <= 0 || maxPoints < 2) return '';
  const slots = Math.min(maxPoints, energy.length);
  const peaks = new Array<number>(slots).fill(0);
  for (const point of energy) {
    const slot = Math.min(slots - 1, Math.max(0, Math.floor((point.time / duration) * slots)));
    peaks[slot] = Math.max(peaks[slot]!, Math.min(1, Math.max(0, point.value)));
  }
  const step = slots > 1 ? width / (slots - 1) : 0;
  const points = peaks.map((v, i) => `${(i * step).toFixed(2)},${(height - v * height).toFixed(2)}`);
  return `M0,${height} L${points.join(' L')} L${width},${height} Z`;
}

/** Index of the item whose `[start, end)` holds `t` (the last one also holds its end); -1 when none. */
function indexAt<T>(items: readonly T[], t: number, start: (item: T) => number, end: (item: T) => number): number {
  let lo = 0;
  let hi = items.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const item = items[mid]!;
    if (t < start(item)) hi = mid - 1;
    else if (t >= end(item) && mid < items.length - 1) lo = mid + 1;
    else return t <= end(item) ? mid : -1;
  }
  return -1;
}

export const sectionAt = (sections: readonly TimelineSection[], t: number): TimelineSection | null =>
  sections[indexAt(sections, t, (s) => s.start, (s) => s.end)] ?? null;

export const chordAt = (chords: readonly TimelineChord[], t: number): TimelineChord | null => {
  const chord = chords[indexAt(chords, t, (c) => c.time, (c) => c.time + c.duration)];
  return chord && t >= chord.time && t < chord.time + chord.duration ? chord : null;
};

/** `m:ss` of a time in seconds. */
export const timecode = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Energy (0–1) at time `t`: the last sample at or before `t` (10 Hz curve), 0 before the first one. */
export function energyAt(energy: readonly TimelineEnergy[], t: number): number {
  let lo = 0;
  let hi = energy.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (energy[mid]!.time <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found < 0 ? 0 : Math.min(1, Math.max(0, energy[found]!.value));
}
