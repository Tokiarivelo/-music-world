"use client";

import dynamic from "next/dynamic";
import type { WorldControls, WorldScene } from "@/xr/world-host";
import { StaffLoader } from "@/components/ui";
import { useT } from "@/i18n";
import type { EditsRemote } from "../lib/edits-storage";
import type { LyricsSearch } from "../lib/lyrics-search";

// The IWSDK world touches window/WebGL/WebXR: never render it on the server.
const WorldCanvas = dynamic(() => import("./WorldCanvas"), {
  ssr: false,
  loading: () => <WorldLoading />,
});

function WorldLoading() {
  const t = useT("world");
  return (
    <div className="flex h-dvh w-full items-center justify-center">
      <StaffLoader label={t("loading")} />
    </div>
  );
}

interface WorldViewProps {
  /** Song, template, seed and audio clock to render; the world stays empty until one is given. */
  scene?: WorldScene;
  /** Player commands used in VR (controllers, spatial panel, pinch). */
  controls?: WorldControls;
  /** Where the note edits of this song are remembered in the browser (the audio hash); none = not remembered. */
  editsKey?: string;
  /** The signed-in owner's copy on the server (a project). */
  editsRemote?: EditsRemote;
  /** "Play my edits" replaces the song: the page mutes it while this is true. */
  onScoreMode?(on: boolean): void;
  /** Offered in the layers panel when the song has a voice but no lyrics. */
  lyricsSearch?: LyricsSearch;
  /** The scene is built and drawn: the page may start the song (called again after each new scene). */
  onLoaded?(): void;
}

export function WorldView({ scene, controls, editsKey, editsRemote, onScoreMode, lyricsSearch, onLoaded }: WorldViewProps) {
  return (
    <WorldCanvas
      controls={controls}
      editsKey={editsKey}
      editsRemote={editsRemote}
      lyricsSearch={lyricsSearch}
      onLoaded={onLoaded}
      onScoreMode={onScoreMode}
      scene={scene}
    />
  );
}
