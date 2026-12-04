/**
 * Plays a note of the song as it sounds in the song: a short slice of its separated stem (the voice for a vocal note, the
 * bass for a bass note, and so on). The player registers one when the stems can be had; the note picker asks it first and
 * falls back to the synthesizer. View-side only: nothing here feeds `worldStateAt`.
 */
import type { Stem } from '@/engine/types';

export interface StemSampler {
  /** Starts loading the stems, so the first click already has them. */
  prepare(): void;
  /** Plays `duration` seconds of `stem` from song time `start`; false when that stem is not available (yet). */
  play(stem: Stem, start: number, duration: number, velocity: number): boolean;
}

class StemSamplerStore {
  private current: StemSampler | null = null;

  set(sampler: StemSampler | null): void {
    this.current = sampler;
  }

  prepare(): void {
    this.current?.prepare();
  }

  play(stem: Stem, start: number, duration: number, velocity: number): boolean {
    return this.current?.play(stem, start, duration, velocity) ?? false;
  }
}

export const stemSampler = new StemSamplerStore();
