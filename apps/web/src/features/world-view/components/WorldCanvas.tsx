"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useT } from "@/i18n";
import type { NavigationState } from "@/xr/navigation/navigation-controller";
import type { ViewPresetId } from "@/xr/navigation/orbit-camera";
import { acquireWorld, releaseWorld } from "@/xr/world-keepalive";
import {
  type WorldControls,
  type WorldHandle,
  type WorldScene,
} from "@/xr/world-host";
import {
  INITIAL_NAVIGATION_STATE,
  useNavigationShortcuts,
  type NavigationCommands,
} from "../hooks/use-navigation-shortcuts";
import { usePaletteOverride, usePaletteStore } from "../hooks/use-palette-override";
import { useHiddenLayers } from "../hooks/use-hidden-layers";
import { useViewPrefs } from "../hooks/use-view-prefs";
import { ViewPopover } from "./ViewPopover";
import { useNoteEdits } from "../hooks/use-note-edits";
import { PlayNotesButton, PlayNotesHint } from "./PlayNotes";
import type { EditsRemote } from "../lib/edits-storage";
import { ColorsPopover } from "./ColorsPopover";
import type { LyricsSearch } from "../lib/lyrics-search";
import { LayersPopover } from "./LayersPopover";
import { LyricsOverlay } from "./LyricsOverlay";
import { useWorldToolsSlot } from "../store/world-tools-slot.store";
import { NavigationControls, type NavMode } from "./NavigationControls";
import { OBJECT_DRAG_TYPE, objectDropOf, type ObjectDrop } from "../lib/object-drop";
import type { ZoneHighlight } from "@/xr/zone-highlight";

interface WorldCanvasProps {
  scene?: WorldScene;
  controls?: WorldControls;
  editsKey?: string;
  editsRemote?: EditsRemote;
  onScoreMode?(on: boolean): void;
  lyricsSearch?: LyricsSearch;
  onLoaded?(): void;
  /** Navigation modes offered in the dock; unset = all of them, vehicles included. */
  navModes?: readonly NavMode[];
  /** Set, the world accepts objects dragged onto it (`application/x-mw-object`) and reports where they land. */
  onObjectDrop?(drop: ObjectDrop): void;
  /** A template zone drawn on the ground of the world; null removes it. */
  highlightZone?: ZoneHighlight | null;
}

export default function WorldCanvas({
  scene,
  controls,
  editsKey,
  editsRemote,
  onScoreMode,
  lyricsSearch,
  onLoaded,
  navModes,
  onObjectDrop,
  highlightZone = null,
}: WorldCanvasProps) {
  const t = useT("world");
  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<WorldHandle | null>(null);
  const [vrSupported, setVrSupported] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [failed, setFailed] = useState(false);
  const [handle, setHandle] = useState<WorldHandle | null>(null);
  const [navigation, setNavigation] = useState<NavigationState>(
    INITIAL_NAVIGATION_STATE,
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let handle: WorldHandle | null = null;

    acquireWorld(container)
      .then(async (created) => {
        if (cancelled) {
          created.dispose();
          return;
        }
        handle = created;
        handleRef.current = created;
        setHandle(created);
        setVrSupported(await created.isVRSupported());
      })
      .catch((error: unknown) => {
        console.error("[world-view] createMusicWorld failed", error);
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (handle) releaseWorld(handle);
      handleRef.current = null;
    };
  }, []);

  // The world is rebuilt from the scene only when it changes (the plan is computed once per song).
  const loadedRef = useRef(onLoaded);
  loadedRef.current = onLoaded;
  useEffect(() => {
    if (!handle || !scene) return;
    let stale = false;
    handle.load(scene);
    // Tell the page once this scene is really on screen (a newer scene makes this call void).
    void handle.whenReady().then(() => {
      if (!stale) loadedRef.current?.();
    });
    return () => {
      stale = true;
    };
  }, [handle, scene]);

  // The listener's colors (I4) go on top of the template after each load.
  usePaletteOverride(handle, scene);
  const paletteStore = usePaletteStore(scene);
  const [hiddenLayers, setHiddenLayers] = useHiddenLayers(handle);
  const [viewPrefs, setViewPrefs] = useViewPrefs(handle);
  const persistence = useMemo(
    () => ({ key: editsKey, remote: editsRemote, onScoreMode }),
    [editsKey, editsRemote, onScoreMode],
  );
  const noteEdits = useNoteEdits(handle, scene, controls, persistence);
  const lyrics = scene?.analysis.lyrics;
  const hasLyrics = !!lyrics && lyrics.length > 0;

  // The zone the editor points at, drawn on the ground (view-only; gone on unmount).
  const zone = highlightZone;
  useEffect(() => {
    if (!handle) return;
    handle.setZoneHighlight(zone);
    return () => handle.setZoneHighlight(null);
    // The zone is compared by value: the page may rebuild the object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle, zone?.xMin, zone?.xMax, zone?.zMin, zone?.zMax, zone?.color, zone === null]);

  // Objects dragged from a palette onto the world: the marker follows the pointer, the drop reports plate metres.
  const acceptsDrag = (e: DragEvent): boolean => !!onObjectDrop && Array.from(e.dataTransfer.types).includes(OBJECT_DRAG_TYPE);
  const onDragOver = (e: DragEvent): void => {
    if (!acceptsDrag(e) || !handle) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    handle.showDropMarker({ x: e.clientX, y: e.clientY });
  };
  const onDragLeave = (e: DragEvent): void => {
    if (!onObjectDrop || !handle) return;
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
    handle.showDropMarker(null);
  };
  const onDrop = (e: DragEvent): void => {
    if (!acceptsDrag(e) || !handle) return;
    e.preventDefault();
    handle.showDropMarker(null);
    const plan = handle.planPointAt(e.clientX, e.clientY);
    if (!plan) return;
    const drop = objectDropOf(e.dataTransfer.getData(OBJECT_DRAG_TYPE), plan);
    if (drop) onObjectDrop?.(drop);
  };

  // Player commands for VR; swapping them never rebuilds the world.
  useEffect(() => {
    handle?.setControls(controls ?? null);
  }, [handle, controls]);

  // The 2D button follows the XR session (07-xr-mode requirement 1.3).
  useEffect(() => handle?.onSessionChange(setImmersive), [handle]);

  // Camera navigation (08-navigation-mode): the buttons and the keys call the same commands.
  useEffect(() => handle?.onNavigationChange(setNavigation), [handle]);
  const exploring = navigation.mode === "explore";
  const walking = navigation.mode === "walk";
  const riding = navigation.mode === "ride";
  const offered = useCallback((mode: NavMode): boolean => !navModes || navModes.includes(mode), [navModes]);
  const commands = useMemo<NavigationCommands | null>(
    () =>
      handle && {
        toggleExplore: () => {
          if (offered("explore")) handle.setCameraMode(exploring ? "cinematic" : "explore");
        },
        toggleWalk: () => {
          if (offered("walk")) handle.setCameraMode(walking ? "cinematic" : "walk");
        },
        toggleRide: () => {
          if (!navModes) handle.setCameraMode(riding ? "cinematic" : "ride");
        },
        selectPreset: (id: ViewPresetId) => handle.setViewPreset(id),
        reset: () => handle.resetView(),
      },
    [handle, exploring, walking, riding, navModes, offered],
  );
  useNavigationShortcuts(commands, !immersive);

  // The colour and layer panels go into the player's World tab when it is mounted, else they float over the world.
  const slot = useWorldToolsSlot((s) => s.slot);
  const docked = useWorldToolsSlot((s) => s.docked);
  const tools = scene && (
        <>
          {paletteStore && (
            <ColorsPopover inline={slot !== null} store={paletteStore} templatePalette={scene.template.palette} />
          )}
          <LayersPopover
            inline={slot !== null}
            activity={() => handle?.activity() ?? null}
            hasLyrics={hasLyrics}
            hidden={hiddenLayers}
            lyricsSearch={lyricsSearch}
            onChange={setHiddenLayers}
            palette={scene.template.palette}
          />
        </>
  );

  return (
    <div className="fixed inset-0" data-world-root>
      <div
        ref={containerRef}
        aria-label={t("canvasLabel")}
        className="h-full w-full"
        onDragLeave={onObjectDrop ? onDragLeave : undefined}
        onDragOver={onObjectDrop ? onDragOver : undefined}
        onDrop={onObjectDrop ? onDrop : undefined}
        role="img"
      />
      {/* Until the world exists the canvas is black: show a calm backdrop and a label instead (fades out once ready). */}
      <div
        aria-live="polite"
        className={`pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-gradient-to-b from-[#0b0e17] via-[#141a2b] to-[#0b0e17] transition-opacity duration-700 ${handle ? "opacity-0" : "opacity-100"}`}
        data-world-loading={handle ? "done" : "pending"}
      >
        {!handle && !failed && (
          <p className="animate-pulse text-sm text-neutral-300">{t("loading")}</p>
        )}
      </div>
      {failed && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm">
          <div className="max-w-md rounded-2xl border border-white/10 bg-[#161a23] p-6 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/20 text-red-400">
              <svg aria-hidden="true" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h2 className="mb-2 text-lg font-semibold text-white">
              {t("webglErrorTitle")}
            </h2>
            <p className="mb-6 text-sm text-neutral-300">
              {t("webglErrorHelp")}
            </p>
            <button
              className="w-full rounded-full bg-[var(--mw-accent,#ffd166)] px-5 py-2.5 font-medium text-black transition hover:opacity-90 active:scale-95"
              onClick={() => window.location.reload()}
              type="button"
            >
              {t("reloadPage")}
            </button>
          </div>
        </div>
      )}
      {commands && !immersive && (
        <NavigationControls
          commands={commands}
          handle={handle}
          navModes={navModes}
          rows={scene && controls ? <PlayNotesHint api={noteEdits} /> : null}
          state={navigation}
        >
          {scene && controls && <PlayNotesButton api={noteEdits} />}
          {scene && <ViewPopover onChange={setViewPrefs} prefs={viewPrefs} />}
        </NavigationControls>
      )}
      {scene && !immersive && (slot ? createPortal(tools, slot) : docked ? null : tools)}
      {scene && !immersive && (
        <>
          {hasLyrics && (
            <LyricsOverlay hidden={hiddenLayers.has("lyrics")} lyrics={lyrics} now={() => scene.clock.now()} />
          )}
        </>
      )}
      {vrSupported && (
        <button
          className="absolute right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))] z-10 rounded-full bg-[var(--mw-accent)] px-6 py-3 font-medium text-black"
          onClick={() =>
            immersive
              ? handleRef.current?.exitVR()
              : handleRef.current?.enterVR()
          }
          type="button"
        >
          {immersive ? t("exitVR") : t("enterVR")}
        </button>
      )}
    </div>
  );
}
