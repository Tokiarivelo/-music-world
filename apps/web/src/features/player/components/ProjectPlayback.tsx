"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { songCredits, usePlaylist } from "@/features/playlist";
import { StaffLoader } from "@/components/ui";
import { useT } from "@/i18n";
import type { Analysis } from "@/templates/generated";
import { extendWithGenericNotes } from "@/engine/generic-notes";
import {
  useDirectedLayout,
  useDirector,
  type DirectorSource,
} from "@/features/director";
import { useStoreTemplates } from "@/features/template-store";
import { WorldView } from "@/features/world-view";
import { loadProjectAudio, loadProjectStems, projectEditsRemote } from "../api/project.api";
import { useLyricsSearch } from "../hooks/use-lyrics-search";
import { useProjectAnalysis } from "../hooks/use-project-analysis";
import { usePlaySeed } from "../hooks/use-play-seed";
import { usePlayerSource } from "./PlayerProvider";
import { useAiTemplateChoice } from "../hooks/use-ai-template-choice";
import { useWorldControls } from "../hooks/use-world-controls";
import { seedFromHash } from "../lib/seed";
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

import type { PlanId } from "@/engine/base-plan";

interface ProjectWorldProps {
  projectId: string;
  analysis: Analysis;
  storeTemplateId: string | null;
  planId: PlanId | null;
}

function ProjectWorld({
  projectId,
  analysis: initial,
  storeTemplateId,
  planId,
}: ProjectWorldProps) {
  const t = useT("player");
  const common = useT("common");
  const loadBuffer = useCallback(() => loadProjectAudio(projectId), [projectId]);
  const loadStems = useCallback(() => loadProjectStems(projectId), [projectId]);
  // The uploaded file name (kept in the playlist) is the song's name; the generic title only until it is known.
  const { ready: playlistReady, played, entries } = usePlaylist();
  const songName = entries.find((e) => e.id === projectId)?.title ?? t("projectTitle");
  const credits = songCredits(songName);
  const player = usePlayerSource({ id: projectId, title: songName, templateRef: storeTemplateId, planRef: planId, loadBuffer, loadStems });
  // The lyrics search updates the analysis of this page (the stored one is updated by the job).
  const [found, setFound] = useState<Analysis | null>(null);
  const analysis = found ?? initial;
  const lyricsSearch = useLyricsSearch(projectId, analysis, setFound);
  const source = useMemo<DirectorSource>(
    () => ({ kind: "project", projectId }),
    [projectId],
  );
  const director = useDirector(source);
  const store = useStoreTemplates(storeTemplateId);
  const choice = useAiTemplateChoice(director, { ...store, requestedPlan: planId });
  const [picking, setPicking] = useState(false);
  const replayer = useReplayWhenReady(player);
  const [panel, setPanel] = useState(false);
  const [keys, setKeys] = useState(false);
  const cinema = useCinemaIdle(player.playing && !panel && !picking);
  const controls = useWorldControls(player, credits.title, choice);
  const { clock } = player;
  const queue = useQueueNavigation({ id: projectId, title: songName, templateRef: storeTemplateId, planRef: choice.plan }, player.restart);
  useMediaSession(player, { title: credits.title, artist: credits.artist ?? common("appName"), artwork: MEDIA_ARTWORK }, queue);
  const template = useDirectedLayout(source, choice.template);
  // Every start of the song goes into this user's list of played songs (kept in this browser only).
  const { durationSec, key: songKey, tempoBpm } = analysis;
  useEffect(() => {
    if (player.run > 0 && playlistReady) played(projectId, t("projectTitle"), { durationSec, key: songKey, tempoBpm, templateRef: storeTemplateId, planRef: choice.plan });
  }, [player.run, playlistReady, played, projectId, t, durationSec, songKey, tempoBpm, storeTemplateId, choice.plan]);
  const seed = usePlaySeed(player.run, seedFromHash(analysis.audioHash));
  const editsRemote = useMemo(() => projectEditsRemote(projectId), [projectId]);
  // A song longer than the analysed first 5 minutes plays whole, with generic notes after the analysis ends.
  const world = useMemo(
    () => extendWithGenericNotes(analysis, player.duration),
    [analysis, player.duration],
  );
  const extended = world !== analysis;
  const scene = useMemo(
    () => ({ analysis: world, template, seed, clock }),
    [world, template, seed, clock],
  );
  return (
    <div className="relative h-dvh w-full" data-cinema={cinema}>
      {choice.ready === false ? <div className="flex h-dvh w-full items-center justify-center bg-[var(--mw-bg)]" aria-busy="true"><StaffLoader label={t("loading")} /></div> : <WorldView controls={controls} onLoaded={replayer.onWorldLoaded} editsKey={analysis.audioHash} editsRemote={editsRemote} lyricsSearch={analysis.lyrics.length === 0 ? lyricsSearch : undefined} onScoreMode={player.setMuted} scene={scene} />}
      <ShortcutSheet open={keys} onClose={() => setKeys(false)} />
      <BackToLibrary />
      <PlayerDock player={player} analysis={analysis} template={template} onChangeWorld={() => setPicking(true)} open={panel} onOpenChange={setPanel} />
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
          info={{ title: credits.title, subtitle: [credits.artist, t("songMeta", { key: analysis.key, bpm: Math.round(analysis.tempoBpm) })].filter(Boolean).join(" · "), cover: storeTemplateId ? undefined : MEDIA_ARTWORK.src }}
        />
        {extended && (
          <p className="text-center text-xs opacity-80">
            {t("genericTail", { minutes: Math.round(analysis.durationSec / 60) })}
          </p>
        )}
      </div>
    </div>
  );
}

/** `/play/<projectId>`: an uploaded song's analysis and audio, rendered with the default template or an AI-generated one. */
export function ProjectPlayback({
  projectId,
  storeTemplateId = null,
  planId = null,
}: {
  projectId: string;
  storeTemplateId?: string | null;
  planId?: PlanId | null;
}) {
  const t = useT("player");
  const state = useProjectAnalysis(projectId);
  if (state.kind === "ready") {
    return (
      <ProjectWorld
        projectId={projectId}
        analysis={state.analysis}
        storeTemplateId={storeTemplateId}
        planId={planId}
      />
    );
  }
  return (
    <div className="flex h-dvh items-center justify-center p-6 text-center">
      {state.kind === "loading" ? (
        <p role="status">{t("loadingProject")}</p>
      ) : (
        <p role="alert" className="text-[var(--mw-accent)]">
          {t.error(state.messageKey)}
        </p>
      )}
    </div>
  );
}
