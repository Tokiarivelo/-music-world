import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { songCredits } from './song-credits';

describe('songCredits', () => {
  it('splits Artist - Title and drops the track number, extension and noise', () => {
    expect(songCredits('03 - Daft Punk - One More Time (Official Video).mp3')).toEqual({ artist: 'Daft Punk', title: 'One More Time' });
    expect(songCredits('Nina_Simone - Feeling Good [HD]')).toEqual({ artist: 'Nina Simone', title: 'Feeling Good' });
  });

  it('keeps the whole name as the title when there is no artist', () => {
    expect(songCredits('Neon Nocturne')).toEqual({ title: 'Neon Nocturne', artist: null });
    expect(songCredits('my-song.wav')).toEqual({ title: 'my-song', artist: null });
  });

  it('property: never an empty title for a non-blank name', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 80 }).filter((s) => s.trim().length > 0), (name) => {
        expect(songCredits(name).title.length).toBeGreaterThan(0);
      }),
    );
  });
});
