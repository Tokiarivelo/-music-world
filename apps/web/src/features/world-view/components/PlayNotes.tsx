"use client";

import { useT } from "@/i18n";
import { GLASS_PILL } from "@/lib/glass";
import { stemSampler } from "@/xr/stem-sampler";
import type { NoteEditsApi } from "../hooks/use-note-edits";

const BUTTON =
  `${GLASS_PILL} px-4 py-2 text-sm text-white ` +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mw-accent)] " +
  "disabled:opacity-40";
const ACTIVE = "bg-[var(--mw-accent)] text-black";

/** "Play with the notes": while on, a click on a note of the world plays it as it sounds in the song. */
export function PlayNotesButton({ api }: { api: NoteEditsApi }) {
  const t = useT("world");
  return (
    <button
      aria-pressed={api.enabled}
      className={`${BUTTON} ${api.enabled ? ACTIVE : ""}`}
      disabled={!api.paused}
      onClick={() => {
        if (!api.enabled) stemSampler.prepare(); // the stems are fetched now, so the first click already has them
        api.setEnabled(!api.enabled);
      }}
      type="button"
    >
      {t("playNotes.toggle")}
    </button>
  );
}

/** What to do next, shown under the dock buttons. */
export function PlayNotesHint({ api }: { api: NoteEditsApi }) {
  const t = useT("world");
  if (!api.paused) return <p className="rounded bg-black/50 px-2 py-1 text-xs text-white/80">{t("playNotes.pauseFirst")}</p>;
  if (api.enabled) return <p className="rounded bg-black/50 px-2 py-1 text-xs text-white/80">{t("playNotes.hint")}</p>;
  return null;
}
