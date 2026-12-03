'use client';

import Link from 'next/link';
import { Icon, IconButton } from '@/components/ui';
import { playPath, songCredits, type PlaylistEntry } from '@/features/playlist';
import { useT } from '@/i18n';
import { formatDuration } from '../lib/format';
import { SongCover } from './SongCover';

/** A song as a square card: the world is the cover, a play button appears on hover and keyboard focus. */
export function SongCard({ entry, onRemove }: { entry: PlaylistEntry; onRemove: (id: string) => void }) {
  const t = useT('library');
  const credits = songCredits(entry.title);
  const meta = [credits.artist, entry.key, entry.durationSec ? formatDuration(entry.durationSec) : null].filter(Boolean).join(' · ');
  return (
    <li className="group flex flex-col gap-2">
      <div className="relative">
        <SongCover templateRef={entry.templateRef} className="w-full rounded-[var(--mw-r-md)]" />
        <Link
          href={playPath(entry)}
          aria-label={t('song.playTitle', { title: entry.title })}
          className="absolute bottom-2 right-2 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--mw-primary)] text-[var(--mw-on-primary)] opacity-0 shadow-[var(--mw-shadow-2)] transition-opacity focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)] group-hover:opacity-100 group-focus-within:opacity-100"
        >
          <Icon name="play" size={18} />
        </Link>
      </div>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={credits.title}>
            {credits.title}
          </p>
          <p className="truncate text-xs text-[var(--mw-text-muted)]">{meta}</p>
        </div>
        <IconButton size="sm" label={t('song.remove', { title: entry.title })} onClick={() => onRemove(entry.id)}>
          <Icon name="close" size={16} />
        </IconButton>
      </div>
    </li>
  );
}
