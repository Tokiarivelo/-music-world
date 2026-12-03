'use client';

import { useState } from 'react';
import { Segmented, type SegmentedOption } from '@/components/ui';
import type { PlaylistEntry } from '@/features/playlist';
import { useT } from '@/i18n';
import { SongCard } from './SongCard';
import { SongRow } from './SongRow';

type View = 'list' | 'grid';

/** "Your songs" with a list / grid toggle. */
export function SongList({ entries, onRemove }: { entries: readonly PlaylistEntry[]; onRemove: (id: string) => void }) {
  const t = useT('library');
  const [view, setView] = useState<View>('list');
  const options: SegmentedOption<View>[] = [
    { value: 'list', label: t('songs.list') },
    { value: 'grid', label: t('songs.grid') },
  ];
  return (
    <section aria-labelledby="library-songs" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="library-songs" className="text-lg font-semibold">
          {t('songs.title')}
        </h2>
        <Segmented label={t('songs.view')} options={options} value={view} onChange={setView} />
      </div>
      {view === 'list' ? (
        <ul className="flex flex-col">
          {entries.map((e) => (
            <SongRow key={e.id} entry={e} onRemove={onRemove} />
          ))}
        </ul>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {entries.map((e) => (
            <SongCard key={e.id} entry={e} onRemove={onRemove} />
          ))}
        </ul>
      )}
    </section>
  );
}
