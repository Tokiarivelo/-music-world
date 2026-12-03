'use client';

import { lyricsAt } from '@/engine/layers';
import type { LyricSegment } from '@/engine/types';
import { useT } from '@/i18n';
import type { AudioClock } from '../interfaces/audio.interfaces';
import { usePlaybackTime } from '../hooks/use-playback-time';

interface LyricsTabProps {
  lyrics: readonly LyricSegment[];
  clock: AudioClock;
  /** Jumps the song to a line. */
  onSeek(sec: number): void;
}

/** Every line of the lyrics, the one being sung highlighted; a click goes to that line. */
export function LyricsTab({ lyrics, clock, onSeek }: LyricsTabProps) {
  const t = useT('player');
  const time = usePlaybackTime(clock);
  if (lyrics.length === 0) return <p className="p-3 text-sm text-[var(--mw-text-muted)]">{t('lyrics.none')}</p>;
  const { current } = lyricsAt(lyrics, time);
  return (
    <ol className="flex flex-col p-2">
      {lyrics.map((line, index) => (
        <li key={`${line.start}-${index}`}>
          <button
            type="button"
            onClick={() => onSeek(line.start)}
            aria-current={index === current ? 'true' : undefined}
            className={`w-full rounded-[var(--mw-r-sm)] px-2 py-1.5 text-left text-sm transition-colors duration-[var(--mw-dur-fast)] hover:bg-[var(--mw-surface-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)] ${
              index === current ? 'font-semibold text-[var(--mw-text)]' : 'text-[var(--mw-text-muted)]'
            }`}
          >
            {line.text}
          </button>
        </li>
      ))}
    </ol>
  );
}
