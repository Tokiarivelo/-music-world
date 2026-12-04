"use client";

import { useEffect, useMemo, useState } from "react";
import type { PlanId } from "@/engine/base-plan";
import { usePlaylist } from "@/features/playlist";
import {
  useDirectedLayout,
  useDirector,
  type DirectorSource,
} from "@/features/director";
import { useStoreTemplates } from "@/features/template-store";
import { WorldView } from "@/features/world-view";
import { loadAudioUrl } from "../api/project.api";
import { StaffLoader } from "@/components/ui";
import { useT } from "@/i18n";
import { GuidedTour } from "@/features/onboarding";
import { DEMO_SEED } from "../consts/player.consts";
import { DEMO_SONG } from "../demo/demo-song";
import { usePlaySeed } from "../hooks/use-play-seed";
import type { SongPlayerDeps } from "../hooks/use-song-player";
import { usePlayerSource } from "./PlayerProvider";
import { useAiTemplateChoice } from "../hooks/use-ai-template-choice";
import { useWorldControls } from "../hooks/use-world-controls";
import { synthesizeSong } from "../lib/synth-song";
import { MEDIA_ARTWORK } from "../consts/player.consts";
import { PlayerBar } from "./PlayerBar";
import { BackToLibrary } from "./BackToLibrary";
import { useCinemaIdle } from "../hooks/use-cinema-idle";
import { PanelToggle } from "./PanelToggle";
import { PlayerSettings } from "./PlayerSettings";
import { PlayerDock } from "./PlayerDock";
import { ShortcutSheet } from "./ShortcutSheet";
import { CaptionsButton } from "./CaptionsButton";
import { ShortcutHint } from "./ShortcutHint";
import { useMediaSession } from "../hooks/use-media-session";
import { useQueueNavigation } from "../hooks/use-queue-navigation";
import { TemplatePickerDialog } from "./TemplatePickerDialog";
import { useReplayWhenReady } from "../hooks/use-replay-when-ready";

const { analysis } = DEMO_SONG;
const DEMO_SOURCE: DirectorSource = { kind: "demo", analysis };

const DEMO_DEPS: SongPlayerDeps = {
  createContext: () => new AudioContext(),
  // The demo must never break: if the MP3 cannot be loaded, play the analysed notes synthesized in the browser.
  loadBuffer: () =>
    loadAudioUrl(DEMO_SONG.audioUrl).catch(() =>
      synthesizeSong(analysis.notes, analysis.durationSec),
    ),
};

/** `/play/demo`: the pre-analysed demo song and its audio, rendered with the default, a store or an AI-generated template
 * (`?template=<store id>` selects a store template). */
export function DemoPlayback({
  storeTemplateId = null,
  planId = null,
}: {
  storeTemplateId?: string | null;
  /** Ground plan asked for in the URL (`?plan=`); null = the world's own. */
  planId?: PlanId | null;
}) {
  const t = useT("player");
  const common = useT("common");
  const player = usePlayerSource({ id: "demo", title: DEMO_SONG.title, templateRef: storeTemplateId, planRef: planId, loadBuffer: DEMO_DEPS.loadBuffer });
  const director = useDirector(DEMO_SOURCE);
  const store = useStoreTemplates(storeTemplateId);
  const choice = useAiTemplateChoice(director, { ...store, requestedPlan: planId });
  const [picking, setPicking] = useState(false);
  const replayer = useReplayWhenReady(player);
  const [panel, setPanel] = useState(false);
  const [keys, setKeys] = useState(false);
  const cinema = useCinemaIdle(player.playing && !panel && !picking);
  const controls = useWorldControls(player, DEMO_SONG.title, choice);
  const { clock } = player;
  const queue = useQueueNavigation({ id: "demo", title: DEMO_SONG.title, templateRef: storeTemplateId, planRef: choice.plan }, player.restart);
  useMediaSession(player, { title: DEMO_SONG.title, artist: common("appName"), artwork: MEDIA_ARTWORK }, queue);
  const template = useDirectedLayout(DEMO_SOURCE, choice.template);
  const { ready: playlistReady, played } = usePlaylist();
  useEffect(() => {
    if (player.run > 0 && playlistReady) {
      played("demo", DEMO_SONG.title, { durationSec: analysis.durationSec, key: analysis.key, tempoBpm: analysis.tempoBpm, templateRef: storeTemplateId, planRef: choice.plan });
    }
  }, [player.run, playlistReady, played, storeTemplateId, choice.plan]);
  const seed = usePlaySeed(player.run, DEMO_SEED);
  const scene = useMemo(
    () => ({ analysis, template, seed, clock }),
    [template, seed, clock],
  );
  return (
    <div className="relative h-dvh w-full" data-cinema={cinema}>
      {choice.ready === false ? <div className="flex h-dvh w-full items-center justify-center bg-[var(--mw-bg)]" aria-busy="true"><StaffLoader label={t("loading")} /></div> : <WorldView controls={controls} onLoaded={replayer.onWorldLoaded} editsKey={analysis.audioHash} onScoreMode={player.setMuted} scene={scene} />}
      <ShortcutSheet open={keys} onClose={() => setKeys(false)} />
      <BackToLibrary />
      <PlayerDock player={player} analysis={analysis} template={template} onChangeWorld={() => setPicking(true)} open={panel} onOpenChange={setPanel} />
      <GuidedTour />
      {/* IWSDK sizes its canvas to the window, so the controls float above it. */}
      {picking && <TemplatePickerDialog choice={choice} onReplay={replayer.replay} onClose={() => setPicking(false)} />}
      <div data-cinema-fade className="absolute inset-x-0 bottom-0 z-10 border-t border-[var(--mw-border)] bg-[var(--mw-surface)]/95 max-md:bg-[var(--mw-surface)]/70 max-md:backdrop-blur-xl max-md:backdrop-saturate-150">
        <PlayerBar
          player={player}
          queue={queue}
          actions={
            <>
              <CaptionsButton disabled={analysis.lyrics.length === 0} />
              <ShortcutHint onOpen={() => setKeys(true)} />
              <PlayerSettings />
              <PanelToggle open={panel} onToggle={() => setPanel((v) => !v)} />
            </>
          }
          analysis={analysis}
          info={{ title: DEMO_SONG.title, subtitle: t("songMeta", { key: analysis.key, bpm: Math.round(analysis.tempoBpm) }), cover: MEDIA_ARTWORK.src }}
        />
        <p className="pb-2 text-center text-xs text-[var(--mw-text-muted)]">{t("demoNote", { title: DEMO_SONG.title })}</p>
      </div>
    </div>
  );
}
