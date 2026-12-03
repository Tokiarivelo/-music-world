'use client';

import Link from 'next/link';
import { Icon, IconButton, Timecode, toast } from '@/components/ui';
import { playPath, songCredits, type PlaylistEntry } from '@/features/playlist';
import { useQueue } from '@/features/queue';
import { useT } from '@/i18n';
import { SongCover } from './SongCover';

const PLAY_OVERLAY =
  'absolute inset-0 flex items-center justify-center rounded-[var(--mw-r-sm)] bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100';

/** A song as a 56 px list row: cover with a play overlay, title, key, BPM and duration (mono), actions. */
export function SongRow({ entry, onRemove }: { entry: PlaylistEntry; onRemove: (id: string) => void }) {
  const t = useT('library');
  const credits = songCredits(entry.title);
  const href = playPath(entry);
  const playNext = useQueue((q) => q.playNext);
  return (
    <li className="group flex h-14 items-center gap-3 rounded-[var(--mw-r-md)] px-2 hover:bg-[var(--mw-surface-2)] focus-within:bg-[var(--mw-surface-2)]">
      <Link href={href} aria-label={t('song.playTitle', { title: entry.title })} className="relative h-10 w-10 shrink-0 rounded-[var(--mw-r-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)]">
        <SongCover templateRef={entry.templateRef} className="h-10 w-10 rounded-[var(--mw-r-sm)]" />
        <span className={PLAY_OVERLAY}>
          <Icon name="play" size={18} />
        </span>
      </Link>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={credits.title}>
          {credits.title}
        </p>
        <p className="truncate text-xs text-[var(--mw-text-muted)]">{[credits.artist, t('song.plays', { count: entry.plays })].filter(Boolean).join(' · ')}</p>
      </div>
      <span className="hidden w-16 truncate text-xs text-[var(--mw-text-muted)] sm:block">{entry.key ?? ''}</span>
      <span className="hidden w-16 font-mono text-xs tabular-nums text-[var(--mw-text-muted)] sm:block">{entry.tempoBpm ? `${Math.round(entry.tempoBpm)} BPM` : ''}</span>
      <span className="w-12 text-right text-xs text-[var(--mw-text-muted)]">{entry.durationSec ? <Timecode seconds={entry.durationSec} /> : ''}</span>
      <IconButton
        size="sm"
        label={t('song.playNext', { title: entry.title })}
        onClick={() => {
          playNext({ id: entry.id, title: entry.title, templateRef: entry.templateRef, planRef: entry.planRef });
          toast(t('song.queued', { title: credits.title }));
        }}
      >
        <Icon name="queue" size={16} />
      </IconButton>
      {entry.id !== 'demo' && (
        <Link
          href={`/choose/${encodeURIComponent(entry.id)}`}
          aria-label={t('song.changeWorld', { title: entry.title })}
          title={t('song.changeWorld', { title: entry.title })}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--mw-surface)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)]"
        >
          <Icon name="create" size={16} />
        </Link>
      )}
      <IconButton size="sm" label={t('song.remove', { title: entry.title })} onClick={() => onRemove(entry.id)}>
        <Icon name="close" size={16} />
      </IconButton>
    </li>
  );
}
