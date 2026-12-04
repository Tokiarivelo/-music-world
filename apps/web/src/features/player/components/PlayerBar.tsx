"use client";

import type { ReactNode } from "react";
import { Icon, IconButton, Skeleton, Slider, Timecode } from "@/components/ui";
import { useQueue, type RepeatMode } from "@/features/queue";
import { useTheme } from "@/features/theme";
import { useT } from "@/i18n";
import type { SongPlayer } from "../hooks/use-song-player";
import { usePlaybackTime } from "../hooks/use-playback-time";
import { useEndOfRun } from "../hooks/use-end-of-run";
import { usePlayerShortcuts } from "../hooks/use-player-shortcuts";
import { timecode, type TimelineChord, type TimelineEnergy, type TimelineSection } from "../lib/timeline";
import { Timeline } from "./Timeline";

const REPEAT_KEY: Record<RepeatMode, "repeat.off" | "repeat.all" | "repeat.one"> = { off: "repeat.off", all: "repeat.all", one: "repeat.one" };

export interface PlayerBarInfo {
  title: string;
  /** "Artist · C major · 120 BPM". */
  subtitle?: string;
  /** Same-origin image of the world; decorative (the title is next to it). */
  cover?: string;
}

interface PlayerBarProps {
  player: SongPlayer;
  /** Global keys (space, arrows). Off where arrows must stay with a text or number field (the template editor). */
  shortcuts?: boolean;
  /** Queue controls (previous always works: it restarts the song when nothing came before). */
  queue?: { hasNext: boolean; next(): void; previous(): void; onEnded(): void };
  /** Song shown on the left of the dock. */
  info?: PlayerBarInfo;
  /** Sections, energy and chords draw the timeline; without them a plain seek slider. */
  analysis?: { sections: readonly TimelineSection[]; energy: readonly TimelineEnergy[]; chords: readonly TimelineChord[] };
  /** Extra buttons at the right end (the side panel toggle, settings). */
  actions?: ReactNode;
  /** Buttons at the left end (back to the library). */
  start?: ReactNode;
}

/** Transport dock: song, shuffle, previous / play / next, repeat, timeline, time, volume. Keys: `usePlayerShortcuts`. */
export function PlayerBar({ player, shortcuts = true, queue, info, analysis, actions, start }: PlayerBarProps) {
  const t = useT("player");
  const time = usePlaybackTime(player.clock);
  const { toggle } = player;
  const { theme } = useTheme();
  const shuffle = useQueue((q) => q.shuffle);
  const repeat = useQueue((q) => q.repeat);
  const toggleShuffle = useQueue((q) => q.toggleShuffle);
  const cycleRepeat = useQueue((q) => q.cycleRepeat);
  useEndOfRun(player, time, queue?.onEnded);
  usePlayerShortcuts(player, shortcuts, queue);

  // Skeleton of the dock's own layout (the world area shows the staff loader); the text is for screen readers.
  if (!player.ready)
    return (
      <div role="status" className="flex h-16 w-full items-center gap-4 px-6">
        <Skeleton className="h-10 w-10" />
        <Skeleton className="h-12 w-12 rounded-full" />
        <Skeleton className="h-2 flex-1" />
        <span className="sr-only">{t("loading")}</span>
      </div>
    );

  return (
    <div role="region" aria-label={t("dockLabel")} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 sm:flex-nowrap sm:gap-4 sm:px-6">
      {start}
      {info && (
        <div className="flex min-w-0 items-center gap-2 sm:w-56">
          {info.cover && (
            // eslint-disable-next-line @next/next/no-img-element -- same-origin static thumbnail
            <img src={info.cover} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-[var(--mw-r-sm)] object-cover" />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium" title={info.title}>
              {info.title}
            </p>
            {info.subtitle && <p className="truncate text-xs text-[var(--mw-text-muted)]">{info.subtitle}</p>}
          </div>
        </div>
      )}
      <div className="flex items-center gap-1">
        {queue && (
          <IconButton size="sm" label={t("shuffle")} pressed={shuffle} onClick={toggleShuffle} className="max-sm:hidden">
            <Icon name="shuffle" size={16} />
          </IconButton>
        )}
        {queue && (
          <IconButton label={t("previous")} onClick={queue.previous}>
            <Icon name="prev" />
          </IconButton>
        )}
        <IconButton variant="filled" size="lg" label={player.playing ? t("pause") : t("play")} onClick={toggle}>
          <Icon name={player.playing ? "pause" : "play"} />
        </IconButton>
        {queue && (
          <IconButton label={t("next")} onClick={queue.next} disabled={!queue.hasNext}>
            <Icon name="next" />
          </IconButton>
        )}
        {queue && (
          <IconButton size="sm" label={t("repeat", { mode: t(REPEAT_KEY[repeat]) })} pressed={repeat !== "off"} onClick={cycleRepeat} className="max-sm:hidden">
            <Icon name="repeat" size={16} />
          </IconButton>
        )}
      </div>
      <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:basis-auto">
        {analysis ? (
          <Timeline
            time={time}
            duration={player.duration}
            sections={analysis.sections}
            energy={analysis.energy}
            chords={analysis.chords}
            onSeek={player.seek}
            ghost={theme === 'kiro' ? (player.clock.isPlaying() ? 'listening' : player.run > 0 && time >= player.duration - 0.05 ? 'happy' : 'asleep') : null}
          />
        ) : (
          <Slider
            label={t("seek")}
            min={0}
            max={player.duration}
            value={Math.min(time, player.duration)}
            valueText={t("seekValue", { time: timecode(time), total: timecode(player.duration) })}
            onChange={player.seek}
            className="min-w-0 flex-1"
          />
        )}
        <span className="shrink-0 text-xs text-[var(--mw-text-muted)]">
          <Timecode seconds={time} /> / <Timecode seconds={player.duration} />
        </span>
      </div>
      {player.setVolume && (
        <div className="hidden items-center gap-1 lg:flex">
          <Icon name="volume" size={18} />
          <Slider
            label={t("volume")}
            min={0}
            max={1}
            step={0.05}
            value={player.volume ?? 1}
            valueText={`${Math.round((player.volume ?? 1) * 100)} %`}
            onChange={player.setVolume}
            className="w-20"
          />
        </div>
      )}
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
  );
}
