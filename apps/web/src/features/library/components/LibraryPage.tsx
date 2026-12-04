"use client";

import { Skeleton } from "@/components/ui";
import { GhostGuide } from "@/features/onboarding";
import { useAddSong } from "@/features/upload";
import { usePlaylist } from "@/features/playlist";
import { useT } from "@/i18n";
import { CatalogSongs } from "./CatalogSongs";
import { ContinueListening } from "./ContinueListening";
import { AnalysingRow } from "./AnalysingRow";
import { DemoHero } from "./DemoHero";
import { DropZone } from "./DropZone";
import { FeaturedWorlds } from "./FeaturedWorlds";
import { SongList } from "./SongList";

/** `/`: the library. The two main actions come first; the songs follow. */
export function LibraryPage() {
  const t = useT("library");
  const { entries, remove, ready } = usePlaylist();
  const songs = entries.filter((e) => e.id !== "demo");
  const openDrawer = useAddSong((a) => a.openDrawer);
  return (
    <DropZone>
      <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
        </header>
        <DemoHero />
        <CatalogSongs />
        <AnalysingRow />
        <ContinueListening entries={songs} onRemove={remove} />
        {!ready && (
          <div aria-hidden="true" className="space-y-2">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        )}
        {ready && songs.length === 0 && (
          <GhostGuide
            variant="empty"
            message={t("empty")}
            action={{ label: t("empty.action"), onClick: () => openDrawer() }}
          />
        )}
        {ready && songs.length > 0 && (
          <SongList entries={songs} onRemove={remove} />
        )}
        <FeaturedWorlds />
      </main>
    </DropZone>
  );
}
