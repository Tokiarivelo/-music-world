"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GhostGuide } from "@/features/onboarding";
import { getProjectAnalysis } from "@/features/player";
import { usePlaylist } from "@/features/playlist";
import { TemplateThumbnail, useGallery } from "@/features/template-store";
import { useT } from "@/i18n";
import { ApiError } from "@/lib/api-error";
import { BUILTIN_TEMPLATES } from "@/templates/default";
import type { Analysis } from "@/templates/generated";
import { CHOOSE_PATH, PLAY_PATH } from "../consts/upload.consts";

const DEFAULT_TEMPLATE = BUILTIN_TEMPLATES[0]!;
const minutes = (sec: number): string =>
  `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;

/** Step 2 of the upload: the song is analysed (and its metadata kept), the user picks a template, then plays. */
export function TemplateChoicePage({ projectId }: { projectId: string }) {
  const t = useT("upload");
  const router = useRouter();
  const playlist = usePlaylist();
  const gallery = useGallery();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  /** '' is the built-in default, otherwise a store template id. */
  const [selected, setSelected] = useState("");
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
    if (ready) add(projectId, title, { templateRef: selected || null });
    router.push(PLAY_PATH(projectId, selected || null));
  };

  const stats = analysis
    ? t("choose.stats", {
        key: analysis.key,
        tempo: Math.round(analysis.tempoBpm),
        duration: minutes(analysis.durationSec),
      })
    : null;

  const choices = [
    {
      id: "",
      name: t("choose.default"),
      thumb: <TemplateThumbnail template={DEFAULT_TEMPLATE} />,
    },
    ...gallery.items.map((item) => ({
      id: item.id,
      name: item.template.name,
      thumb: <TemplateThumbnail item={item} />,
    })),
  ];

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start">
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
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <header className="space-y-1">
          <h1 className="text-3xl font-semibold text-[var(--mw-primary)]">
            {t("choose.title")}
          </h1>
          <p className="text-sm opacity-80">{t("choose.intro")}</p>
          <p className="text-sm">
            <strong>{title}</strong>
            {stats && <span className="opacity-70"> · {stats}</span>}
          </p>
        </header>
        {errorKey && <GhostGuide variant="alert" message={t.error(errorKey)} />}
        {!analysis && !errorKey && <p role="status">{t("choose.loading")}</p>}
        <section
          aria-label={t("choose.templates")}
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
        >
          {choices.map((c) => (
            <button
              key={c.id || "default"}
              type="button"
              aria-pressed={selected === c.id}
              onClick={() => setSelected(c.id)}
              className={`flex flex-col gap-2 rounded-lg border p-2 text-left ${
                selected === c.id
                  ? "border-[var(--mw-primary)] bg-white/10"
                  : "border-white/10 bg-white/5"
              }`}
            >
              {c.thumb}
              <span className="font-medium">{c.name}</span>
              <span className="text-xs opacity-70">
                {selected === c.id ? t("choose.selected") : t("choose.select")}
              </span>
            </button>
          ))}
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
        <div className="sticky bottom-0 flex items-center justify-between gap-3 bg-[var(--mw-bg)]/90 py-3">
          <Link href="/upload" className="text-sm underline">
            {t("choose.upload")}
          </Link>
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
