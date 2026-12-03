"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { GhostGuide } from "@/features/onboarding";
import { getProjectAnalysis } from "@/features/player";
import { usePlaylist } from "@/features/playlist";
import { useGallery } from "@/features/template-store";
import { WorldPlanPicker } from "@/features/world-view";
import type { PlanId } from "@/engine/base-plan";
import { useT } from "@/i18n";
import { ApiError } from "@/lib/api-error";
import { BUILTIN_TEMPLATES } from "@/templates/default";
import type { Analysis } from "@/templates/generated";
import { CHOOSE_PATH, PLAY_PATH } from "../consts/upload.consts";

const DEFAULT_TEMPLATE = BUILTIN_TEMPLATES[0]!;
const minutes = (sec: number): string =>
  `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;

/** Step 2 of the upload: the song is analysed (and its metadata kept), the user picks a template, then plays. */
export function TemplateChoicePage({
  projectId,
  compact = false,
  onPlay,
}: {
  projectId: string;
  /** Inside the Add song drawer: no song list and no page title. */
  compact?: boolean;
  /** Called before going to the world (the drawer closes). */
  onPlay?(): void;
}) {
  const t = useT("upload");
  const router = useRouter();
  const playlist = usePlaylist();
  const gallery = useGallery();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  /** '' is the built-in default, otherwise a store template id. */
  const [selected, setSelected] = useState("");
  /** null = the plan the chosen world comes with. */
  const [plan, setPlan] = useState<PlanId | null>(null);
  const { ready, add } = playlist;
  const title =
    playlist.entries.find((e) => e.id === projectId)?.title ?? t("choose.song");
  // Songs already uploaded and analysed (the demo song has no analysis to fetch, it opens from its own page).
  const songs = playlist.entries.filter((e) => e.id !== "demo");

  useEffect(() => {
    let alive = true;
    getProjectAnalysis(projectId).then(
      (a) => alive && setAnalysis(a),
      (error: unknown) =>
        alive &&
        setErrorKey(error instanceof ApiError ? error.code : "UNKNOWN"),
    );
    return () => {
      alive = false;
    };
  }, [projectId]);

  // Keep the song's metadata in the playlist: the analysis is never needed again to list the song.
  useEffect(() => {
    if (!ready || !analysis) return;
    add(projectId, title, {
      durationSec: analysis.durationSec,
      key: analysis.key,
      tempoBpm: analysis.tempoBpm,
    });
  }, [ready, analysis, add, projectId, title]);

  const play = () => {
    if (ready)
      add(projectId, title, { templateRef: selected || null, planRef: plan });
    onPlay?.();
    router.push(PLAY_PATH(projectId, selected || null, plan));
  };

  const stats = analysis
    ? t("choose.stats", {
        key: analysis.key,
        tempo: Math.round(analysis.tempoBpm),
        duration: minutes(analysis.durationSec),
      })
    : null;

  // The world and its ground plan are two choices; without a plan choice the world keeps its own.
  const worlds = useMemo(
    () => [
      { id: "", template: DEFAULT_TEMPLATE, caption: t("choose.default") },
      ...gallery.items.map((item) => ({
        id: item.id,
        template: item.template,
        caption: t("choose.by", { author: item.author.displayName }),
      })),
    ],
    [gallery.items, t],
  );

  return (
    <div
      className={
        compact
          ? "flex flex-col gap-4"
          : "flex flex-col gap-4 md:flex-row md:items-start"
      }
    >
      {!compact && (
        <aside
          aria-label={t("choose.songs")}
          className="w-full shrink-0 space-y-2 md:sticky md:top-4 md:w-64"
        >
          <h2 className="text-lg font-semibold">{t("choose.songs")}</h2>
          <p className="text-xs opacity-70">{t("choose.songsHint")}</p>
          <ul className="max-h-64 space-y-1 overflow-y-auto md:max-h-[70dvh]">
            {songs.map((e) => (
              <li key={e.id}>
                <Link
                  href={CHOOSE_PATH(e.id)}
                  aria-current={e.id === projectId ? "page" : undefined}
                  className={`block rounded-lg border p-2 text-sm ${
                    e.id === projectId
                      ? "border-[var(--mw-primary)] bg-white/10"
                      : "border-white/10 bg-white/5"
                  }`}
                >
                  <span className="block truncate font-medium">{e.title}</span>
                  <span className="block truncate text-xs opacity-70">
                    {[
                      e.key,
                      e.tempoBpm ? `${Math.round(e.tempoBpm)} BPM` : null,
                      e.durationSec ? minutes(e.durationSec) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <header className="space-y-1">
          {compact ? (
            <h3 className="text-base font-semibold">{t("choose.title")}</h3>
          ) : (
            <h1 className="text-3xl font-semibold text-[var(--mw-primary-text)]">
              {t("choose.title")}
            </h1>
          )}
          <p className="text-sm opacity-80">{t("choose.intro")}</p>
          <p className="text-sm">
            <strong>{title}</strong>
            {stats && <span className="opacity-70"> · {stats}</span>}
          </p>
        </header>
        {errorKey && <GhostGuide variant="alert" message={t.error(errorKey)} />}
        {!analysis && !errorKey && <p role="status">{t("choose.loading")}</p>}
        <section aria-label={t("choose.templates")}>
          <WorldPlanPicker
            worlds={worlds}
            worldId={selected}
            onWorld={setSelected}
            plan={plan}
            onPlan={setPlan}
          />
        </section>
        {gallery.status === "error" && (
          <p className="text-xs opacity-70">{t("choose.storeOffline")}</p>
        )}
        {gallery.hasMore && gallery.status === "ready" && (
          <button
            type="button"
            onClick={gallery.loadMore}
            className="self-center rounded-full border border-white/30 px-4 py-2"
          >
            {t("choose.more")}
          </button>
        )}
        <div
          className={`sticky bottom-0 flex items-center justify-between gap-3 py-3 ${compact ? "bg-[var(--mw-surface)]" : "bg-[var(--mw-bg)]/90"}`}
        >
          {!compact ? (
            <Link href="/upload" className="text-sm underline">
              {t("choose.upload")}
            </Link>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={play}
            disabled={!analysis}
            className="rounded-full bg-[var(--mw-secondary)] px-8 py-3 font-medium text-black disabled:opacity-50"
          >
            {t("choose.play")}
          </button>
        </div>
      </div>
    </div>
  );
}
