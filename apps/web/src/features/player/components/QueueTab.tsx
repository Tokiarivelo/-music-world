'use client';

import Link from 'next/link';
import { Icon, IconButton } from '@/components/ui';
import { playPath } from '@/features/playlist';
import { useQueue, type RepeatMode } from '@/features/queue';
import { useT } from '@/i18n';

const REPEAT_KEY: Record<RepeatMode, 'repeat.off' | 'repeat.all' | 'repeat.one'> = {
  off: 'repeat.off',
  all: 'repeat.all',
  one: 'repeat.one',
};

/** "Up next": the song playing, the queued songs, shuffle and repeat. */
export function QueueTab() {
  const t = useT('player');
  const { current, upNext, shuffle, repeat, remove, toggleShuffle, cycleRepeat } = useQueue();
  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-center justify-end gap-1">
        <IconButton size="sm" label={t('shuffle')} pressed={shuffle} onClick={toggleShuffle}>
          <Icon name="shuffle" size={16} />
        </IconButton>
        <IconButton size="sm" label={t('repeat', { mode: t(REPEAT_KEY[repeat]) })} pressed={repeat !== 'off'} onClick={cycleRepeat}>
          <Icon name="repeat" size={16} />
        </IconButton>
      </div>
      {current && (
        <div>
          <p className="text-xs uppercase tracking-wide text-[var(--mw-text-muted)]">{t('queue.nowPlaying')}</p>
          <p className="truncate text-sm font-medium" title={current.title}>
            {current.title}
          </p>
        </div>
      )}
      {upNext.length === 0 ? (
        <p className="text-sm text-[var(--mw-text-muted)]">{t('queue.empty')}</p>
      ) : (
        <ul className="flex flex-col">
          {upNext.map((item) => (
            <li key={item.id} className="flex h-10 items-center gap-2 rounded-[var(--mw-r-sm)] px-1 hover:bg-[var(--mw-surface-2)]">
              <Link href={playPath(item)} className="min-w-0 flex-1 truncate text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)]" title={item.title}>
                {item.title}
              </Link>
              <IconButton size="sm" label={t('queue.remove', { title: item.title })} onClick={() => remove(item.id)}>
                <Icon name="close" size={14} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
