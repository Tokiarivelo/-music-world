"use client";

import { useEffect, useRef } from "react";
import { Icon, IconButton, Slider } from "@/components/ui";
import { useT } from "@/i18n";
import type { SongPlayer } from "../hooks/use-song-player";
import { usePlaybackTime } from "../hooks/use-playback-time";
import { usePlayerShortcuts } from "../hooks/use-player-shortcuts";

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

interface PlayerBarProps {
  player: SongPlayer;
  /** Global keys (space, arrows). Off where arrows must stay with a text or number field (the template editor). */
  shortcuts?: boolean;
  /** Queue controls (previous always works: it restarts the song when nothing came before). */
  queue?: { hasNext: boolean; next(): void; previous(): void; onEnded(): void };
}

/** Play/pause, seek slider and time; keyboard: see `usePlayerShortcuts`. */
export function PlayerBar({ player, shortcuts = true, queue }: PlayerBarProps) {
  const t = useT("player");
  const time = usePlaybackTime(player.clock);
  const { toggle } = player;
  const endedRun = useRef(0);
  const onEnded = queue?.onEnded;
  useEffect(() => {
    if (!onEnded || player.run === 0 || player.duration <= 0 || endedRun.current === player.run) return;
    if (time >= player.duration - 0.05) {
      endedRun.current = player.run;
      onEnded();
    }
  }, [time, player.run, player.duration, onEnded]);

  usePlayerShortcuts(player, shortcuts, queue);

  if (!player.ready)
    return <p className="p-4 text-center text-sm">{t("loading")}</p>;

  return (
    <div className="flex w-full items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6">
      {queue && (
        <IconButton label={t("previous")} onClick={queue.previous}>
          <Icon name="prev" />
        </IconButton>
      )}
      <button
        aria-label={player.playing ? t("pause") : t("play")}
        className="min-w-20 rounded-full bg-[var(--mw-primary)] px-4 py-2 font-medium text-black"
        onClick={toggle}
        type="button"
      >
        {player.playing ? t("pause") : t("play")}
      </button>
      {queue && (
        <IconButton label={t("next")} onClick={queue.next} disabled={!queue.hasNext}>
          <Icon name="next" />
        </IconButton>
      )}
      <input
        aria-label={t("seek")}
        className="flex-1 accent-[var(--mw-accent)]"
        max={player.duration}
        min={0}
        onChange={(e) => player.seek(Number(e.target.value))}
        step={0.01}
        type="range"
        value={Math.min(time, player.duration)}
      />
      {player.setVolume && (
        <div className="hidden items-center gap-1 sm:flex">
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
      <span className="w-24 text-right text-sm tabular-nums">
        {formatTime(time)} / {formatTime(player.duration)}
      </span>
    </div>
  );
}
