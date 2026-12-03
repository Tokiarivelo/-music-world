'use client';

import { useMemo, useState, type PointerEvent } from 'react';
import { Ghost, type GhostMood } from '@/components/ui';
import { useT } from '@/i18n';
import { chordAt, energyAt, energyPath, sectionAt, timecode, type TimelineChord, type TimelineEnergy, type TimelineSection } from '../lib/timeline';

/** Section band colours, by index: the three accents of the theme in turn. */
const BAND = ['bg-[var(--mw-primary)]', 'bg-[var(--mw-secondary)]', 'bg-[var(--mw-accent)]'] as const;
const VIEW_W = 1000;
const VIEW_H = 100;

interface TimelineProps {
  time: number;
  duration: number;
  sections: readonly TimelineSection[];
  energy: readonly TimelineEnergy[];
  chords: readonly TimelineChord[];
  onSeek(sec: number): void;
  /** Theme `kiro`: the ghost rides the playhead with a note trail; its mood tells play, pause and end. */
  ghost?: GhostMood | null;
}

/**
 * Resolve-like ruler of the song: section bands, the energy lane, progress and playhead; hovering shows the time,
 * section and chord there. A native range input on top gives keyboard seek and the spoken value.
 */
export function Timeline({ time, duration, sections, energy, chords, onSeek, ghost = null }: TimelineProps) {
  const t = useT('player');
  const [hover, setHover] = useState<number | null>(null);
  const path = useMemo(() => energyPath(energy, duration, VIEW_W, VIEW_H), [energy, duration]);
  const span = duration > 0 ? duration : 1;
  const at = Math.min(time, duration);
  const onMove = (event: PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    setHover(Math.min(duration, Math.max(0, ((event.clientX - box.left) / Math.max(1, box.width)) * duration)));
  };
  const hoverSection = hover === null ? null : sectionAt(sections, hover);
  const hoverChord = hover === null ? null : chordAt(chords, hover);

  return (
    <div className="group relative h-8 min-w-0 flex-1 rounded-[var(--mw-r-sm)] has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[var(--mw-focus)]" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
      <div aria-hidden="true" className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-[var(--mw-surface-2)] transition-[height] duration-[var(--mw-dur-fast)] group-hover:h-6">
        {sections.map((section, index) => (
          <div
            key={`${section.start}-${index}`}
            className={`absolute inset-y-0 opacity-25 ${BAND[index % BAND.length]}`}
            style={{ left: `${(section.start / span) * 100}%`, width: `${((section.end - section.start) / span) * 100}%` }}
          />
        ))}
        {path && (
          <svg className="absolute inset-0 h-full w-full text-[var(--mw-text-muted)] opacity-50" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none">
            <path d={path} fill="currentColor" />
          </svg>
        )}
        <div className="absolute inset-y-0 left-0 bg-[var(--mw-primary)]/50" style={{ width: `${(at / span) * 100}%` }} />
        {!ghost && <div className="absolute inset-y-0 w-0.5 bg-[var(--mw-text)]" style={{ left: `${(at / span) * 100}%` }} />}
      </div>
      {ghost && (
        <div aria-hidden="true" data-ghost-playhead className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(at / span) * 100}%` }}>
          {ghost === 'listening' && (
            <span className="absolute right-full top-1/2 flex -translate-y-1/2 gap-1 pr-1 text-[10px] leading-none text-[var(--mw-primary-text)]">
              <span className="opacity-30">♪</span>
              <span className="opacity-60">♫</span>
              <span>♪</span>
            </span>
          )}
          <Ghost mood={ghost} size={26} pulse={ghost === 'listening' ? energyAt(energy, at) : 0} />
        </div>
      )}
      {hover !== null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-full mb-1 -translate-x-1/2 whitespace-nowrap rounded-[var(--mw-r-sm)] border border-[var(--mw-border)] bg-[var(--mw-surface)] px-2 py-1 text-xs shadow-[var(--mw-shadow-1)]"
          style={{ left: `${(hover / span) * 100}%` }}
        >
          <span className="font-mono tabular-nums">{timecode(hover)}</span>
          {hoverSection && <span className="ml-2 text-[var(--mw-text-muted)]">{hoverSection.label}</span>}
          {hoverChord && <span className="ml-2 font-medium">{hoverChord.label}</span>}
        </div>
      )}
      <input
        type="range"
        aria-label={t('seek')}
        aria-valuetext={t('seekValue', { time: timecode(at), total: timecode(duration) })}
        min={0}
        max={duration}
        step={0.01}
        value={at}
        onChange={(event) => onSeek(Number(event.target.value))}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}
