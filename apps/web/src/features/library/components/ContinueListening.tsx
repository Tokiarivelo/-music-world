'use client';

import type { PlaylistEntry } from '@/features/playlist';
import { useT } from '@/i18n';
import { CONTINUE_LIMIT } from '../consts/library.consts';
import { SongCard } from './SongCard';

/** The songs played most recently (the playlist is already sorted by last play), as cards. */
export function ContinueListening({ entries, onRemove }: { entries: readonly PlaylistEntry[]; onRemove: (id: string) => void }) {
  const t = useT('library');
  const recent = entries.filter((e) => e.lastPlayedAt !== null).slice(0, CONTINUE_LIMIT);
  if (recent.length === 0) return null;
  return (
    <section aria-labelledby="library-continue" className="space-y-3">
      <h2 id="library-continue" className="text-lg font-semibold">
        {t('continue.title')}
      </h2>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {recent.map((e) => (
          <SongCard key={e.id} entry={e} onRemove={onRemove} />
        ))}
      </ul>
    </section>
  );
}
