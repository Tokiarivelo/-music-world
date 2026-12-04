'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Icon, Skeleton, Timecode } from '@/components/ui';
import { playPath, usePlaylist } from '@/features/playlist';
import { useT } from '@/i18n';
import { CATALOG_WORLDS, DEMO_WORLD } from '../consts/library.consts';
import { listCatalogSongs, type CatalogSong } from '../lib/catalog-api';

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; songs: CatalogSong[] };

/** The free songs of the catalog (public domain or free to use, with their credit). Absent when the API cannot be reached. */
export function CatalogSongs() {
  const t = useT('library');
  const { add } = usePlaylist();
  const [state, setState] = useState<State>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    listCatalogSongs()
      .then((songs) => live && setState({ status: 'ready', songs }))
      .catch(() => live && setState({ status: 'error' }));
    return () => {
      live = false;
    };
  }, []);
  if (state.status === 'error' || (state.status === 'ready' && state.songs.length === 0)) return null;
  return (
    <section aria-labelledby="library-catalog" className="space-y-3">
      <h2 id="library-catalog" className="text-lg font-semibold">
        {t('catalog.title')}
      </h2>
      {state.status === 'loading' ? (
        <div aria-hidden="true" className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : (
        <ul className="flex flex-col">
          <li className="group flex min-h-14 items-center gap-3 rounded-[var(--mw-r-md)] px-2 hover:bg-[var(--mw-surface-2)] focus-within:bg-[var(--mw-surface-2)]">
            <Link
              href={playPath({ id: 'demo', templateRef: DEMO_WORLD })}
              aria-label={t('song.playTitle', { title: t('demo.title') })}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--mw-primary)] text-[var(--mw-on-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)]"
            >
              <Icon name="play" size={18} />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{t('demo.title')}</p>
              <p className="truncate text-xs text-[var(--mw-text-muted)]">{t('demo.hint')}</p>
            </div>
          </li>
          {state.songs.map((song) => (
            <li key={song.slug} className="group flex min-h-14 items-center gap-3 rounded-[var(--mw-r-md)] px-2 hover:bg-[var(--mw-surface-2)] focus-within:bg-[var(--mw-surface-2)]">
              <Link
                href={playPath({ id: song.projectId, templateRef: CATALOG_WORLDS[song.slug] ?? null })}
                aria-label={t('song.playTitle', { title: song.title })}
                onClick={() => add(song.projectId, `${song.artist} - ${song.title}`, { durationSec: song.durationSec, key: song.key, tempoBpm: song.tempoBpm, templateRef: CATALOG_WORLDS[song.slug] ?? null })}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--mw-primary)] text-[var(--mw-on-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)]"
              >
                <Icon name="play" size={18} />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" title={song.title}>
                  {song.title}
                </p>
                <p className="truncate text-xs text-[var(--mw-text-muted)]">{t('catalog.credit', { artist: song.artist, license: song.license })}</p>
              </div>
              <span className="hidden w-16 truncate text-xs text-[var(--mw-text-muted)] sm:block">{song.key ?? ''}</span>
              <span className="hidden w-16 font-mono text-xs tabular-nums text-[var(--mw-text-muted)] sm:block">{song.tempoBpm ? `${Math.round(song.tempoBpm)} BPM` : ''}</span>
              <span className="w-12 text-right text-xs text-[var(--mw-text-muted)]">
                <Timecode seconds={song.durationSec} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
