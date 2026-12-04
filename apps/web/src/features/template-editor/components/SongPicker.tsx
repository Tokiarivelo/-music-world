'use client';

import { useEffect, useId, useRef } from 'react';
import { useSession } from '@/features/auth';
import { usePlaylist } from '@/features/playlist';
import { useAddSong } from '@/features/upload';
import { useT } from '@/i18n';
import { CONTROL } from '../consts/ui.consts';

const DEMO = '';
const IMPORT = '__import__';

interface SongPickerProps {
  /** The project the preview plays, or null for the demo song. */
  projectId: string | null;
  onChange(projectId: string | null): void;
}

/** The song the editor previews: the demo, one of the user's songs, or a new one through the Add song drawer. */
export function SongPicker({ projectId, onChange }: SongPickerProps) {
  const t = useT('editor');
  const id = useId();
  const { user } = useSession();
  const { entries } = usePlaylist();
  const openDrawer = useAddSong((a) => a.openDrawer);
  const analysedId = useAddSong((a) => a.analysedId);
  const waiting = useRef(false);
  const songs = user ? entries.filter((e) => e.id !== 'demo') : [];
  const known = projectId === null || songs.some((s) => s.id === projectId);

  // The upload the user started from here finished: use that project as the song.
  useEffect(() => {
    if (!waiting.current || analysedId === null) return;
    waiting.current = false;
    onChange(analysedId);
  }, [analysedId, onChange]);

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs font-medium text-[var(--mw-text-muted)]">
        {t('song.label')}
      </label>
      <select
        id={id}
        className={`${CONTROL} max-w-44 truncate`}
        value={projectId ?? DEMO}
        onChange={(e) => {
          if (e.target.value === IMPORT) {
            waiting.current = true;
            openDrawer();
          } else onChange(e.target.value === DEMO ? null : e.target.value);
        }}
      >
        <option value={DEMO}>{t('song.demo')}</option>
        {songs.length > 0 && (
          <optgroup label={t('song.mine')}>
            {songs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </optgroup>
        )}
        {!known && projectId !== null && <option value={projectId}>{t('song.current')}</option>}
        <option value={IMPORT}>{t('song.import')}</option>
      </select>
    </div>
  );
}
