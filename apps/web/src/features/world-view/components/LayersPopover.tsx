"use client";

import { useEffect, useState } from "react";
import {
  LAYER_COLORS,
  LAYER_IDS,
  PRESET_IDS,
  STEM_LAYERS,
  presetHidden,
  presetOf,
  toggleLayer,
  type Activity,
  type HiddenLayers,
  type LayerId,
} from "@/engine/layers";
import { useT } from "@/i18n";
import { GLASS_PANEL, GLASS_PILL } from "@/lib/glass";
import type { Palette } from "@/xr/palette-generator";
import type { LyricsSearch } from "../lib/lyrics-search";

interface LayersPopoverProps {
  hidden: HiddenLayers;
  onChange(next: HiddenLayers): void;
  /** Whether the song has lyrics: without them the Lyrics toggle is disabled and says why. */
  hasLyrics: boolean;
  palette: Palette;
  /** Offered instead of the "add a .lrc" hint when the song has a voice (project pages only). */
  lyricsSearch?: LyricsSearch;
  /** Polled for the activity meters (about 10 times a second while the panel is open). */
  activity(): Activity | null;
  /** Inside the player's World tab: always open, no toggle button, no floating glass. */
  inline?: boolean;
}

const BUTTON =
  `${GLASS_PILL} px-4 py-2 text-sm text-white ` +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mw-accent)] " +
  "disabled:opacity-40";
const ACTIVE = "bg-[var(--mw-accent)] text-black";
export const METER_INTERVAL_MS = 100;
/** Reduced motion (I5 task 5): the meters update a few times a second instead of ten, with no CSS transition. */
export const METER_INTERVAL_REDUCED_MS = 500;

function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The color a layer wears in the panel: the one its notes have on the 3D staff; the staff shows the template's own. */
function swatchOf(id: LayerId, palette: Palette): string {
  return id === "staff" ? palette.staff : LAYER_COLORS[id];
}

/** "Layers" popover (I5): a toggle per stem, chords, lyrics, effects and staff, presets, and a meter per stem. */
export function LayersPopover({ hidden, onChange, hasLyrics, palette, activity, lyricsSearch, inline = false }: LayersPopoverProps) {
  const t = useT("world");
  const [open, setOpen] = useState(false);
  const [levels, setLevels] = useState<Activity | null>(null);

  const shown = open || inline;
  useEffect(() => {
    if (!shown) return;
    const every = prefersReducedMotion() ? METER_INTERVAL_REDUCED_MS : METER_INTERVAL_MS;
    const id = setInterval(() => setLevels(activity()), every);
    return () => clearInterval(id);
  }, [shown, activity]);

  const preset = presetOf(hidden);
  return (
    <div className={inline ? "flex flex-col gap-2" : "absolute bottom-28 left-[8.5rem] z-10 flex max-w-[calc(100%-9.5rem)] flex-col items-start gap-2"}>
      {shown && (
        <section
          aria-label={t("layers.title")}
          className={inline ? "space-y-3 text-sm" : `max-h-[calc(100vh-21rem)] w-72 max-w-full space-y-3 overflow-y-auto ${GLASS_PANEL} p-4 text-sm`}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
        >
          <div aria-label={t("layers.presets")} className="flex flex-wrap gap-2" role="group">
            {PRESET_IDS.map((id) => (
              <button
                aria-pressed={preset === id}
                className={`${BUTTON} ${preset === id ? ACTIVE : ""}`}
                key={id}
                onClick={() => onChange(presetHidden(id))}
                type="button"
              >
                {t(`layers.preset.${id}`)}
              </button>
            ))}
          </div>
          <p className="px-1 text-xs text-white/80">{t("layers.soundHint")}</p>
          <ul className="space-y-2">
            {LAYER_IDS.map((id) => {
              const disabled = id === "lyrics" && !hasLyrics;
              const shown = !hidden.has(id) && !disabled;
              const level = (STEM_LAYERS as readonly string[]).includes(id) ? levels?.[id as keyof Activity] ?? 0 : null;
              return (
                <li className="space-y-1" key={id}>
                  <button
                    aria-pressed={shown}
                    className={`${BUTTON} flex w-full items-center gap-3 text-left ${shown ? "" : "opacity-60"}`}
                    disabled={disabled}
                    onClick={() => onChange(toggleLayer(hidden, id))}
                    type="button"
                  >
                    <span aria-hidden className="h-4 w-4 shrink-0 rounded-full border border-white/40" style={{ background: swatchOf(id, palette) }} />
                    <span className="flex-1">{t(`layer.${id}`)}</span>
                    {level !== null && (
                      <span aria-hidden className="h-1.5 w-12 overflow-hidden rounded bg-white/20">
                        <span className="block h-full bg-[var(--mw-accent)]" style={{ width: `${Math.round(level * 100)}%` }} />
                      </span>
                    )}
                  </button>
                  {disabled && (
                    <div className="space-y-1 px-2 text-xs text-white/80">
                      {lyricsSearch?.voice ? (
                        <>
                          <button
                            className={`${BUTTON} w-full`}
                            disabled={lyricsSearch.status === "searching"}
                            onClick={() => lyricsSearch.start()}
                            type="button"
                          >
                            {t(lyricsSearch.status === "searching" ? "layers.searching" : "layers.searchLyrics")}
                          </button>
                          {lyricsSearch.status === "notFound" && (
                            <>
                              <p role="status">{t("layers.lyricsNotFound")}</p>
                              <LyricsQueryForm search={lyricsSearch} />
                            </>
                          )}
                          {lyricsSearch.status === "failed" && <p role="alert">{t("layers.lyricsFailed")}</p>}
                        </>
                      ) : (
                        <p>{t(lyricsSearch ? "layers.noVoice" : "layers.noLyrics")}</p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {!inline && (
      <button aria-expanded={open} className={BUTTON} onClick={() => setOpen(!open)} type="button">
        {t("layers.title")}
      </button>
      )}
    </div>
  );
}

/** Asks for the artist and title when the file's own tags led nowhere (I22). */
function LyricsQueryForm({ search }: { search: LyricsSearch }) {
  const t = useT("world");
  const [artist, setArtist] = useState("");
  const [title, setTitle] = useState("");
  const ready = artist.trim() !== "" && title.trim() !== "";
  return (
    <form
      className="space-y-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) search.start({ artist: artist.trim(), title: title.trim() });
      }}
    >
      <p>{t("layers.lyricsTypeIt")}</p>
      <input
        aria-label={t("layers.lyricsArtist")}
        className="w-full rounded bg-white/10 px-2 py-1"
        maxLength={200}
        onChange={(event) => setArtist(event.target.value)}
        placeholder={t("layers.lyricsArtist")}
        value={artist}
      />
      <input
        aria-label={t("layers.lyricsTitle")}
        className="w-full rounded bg-white/10 px-2 py-1"
        maxLength={200}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={t("layers.lyricsTitle")}
        value={title}
      />
      <button className={`${BUTTON} w-full`} disabled={!ready} type="submit">
        {t("layers.lyricsSearchTyped")}
      </button>
    </form>
  );
}
