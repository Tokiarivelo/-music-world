'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, IconButton } from '@/components/ui';
import { playPath, songCredits } from '@/features/playlist';
import type { QueueItem } from '@/features/queue';
import { useT } from '@/i18n';
import { useRailOpen } from '@/lib/shell-rail';
import { MEDIA_ARTWORK } from '../consts/player.consts';
import { useEndOfRun } from '../hooks/use-end-of-run';
import { useMediaSession } from '../hooks/use-media-session';
import { usePlaybackTime } from '../hooks/use-playback-time';
import { useQueueNavigation } from '../hooks/use-queue-navigation';
import type { SongPlayer } from '../hooks/use-song-player';
import { useSharedPlayer } from './PlayerProvider';

const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/** Pages that bring their own preview player (template editor, map creator): no mini player over them. */
const OWN_PLAYER_ROUTES = ['/editor', '/maps'];

/** True when the mini player is drawn (a song is loaded and the page has no player of its own); the shell pads for it. */
export function useMiniPlayerVisible(): boolean {
  const { player, source } = useSharedPlayer();
  const pathname = usePathname();
  const own = OWN_PLAYER_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
  return source !== null && player.ready && !own;
}

/** The song that keeps playing while the user browses, above the bottom of the shell; nothing before a song is loaded. */
export function MiniPlayer() {
  const { player, source } = useSharedPlayer();
  if (!useMiniPlayerVisible()) return null;
  if (!source) return null;
  return <MiniPlayerBar player={player} source={source} />;
}

function MiniPlayerBar({ player, source }: { player: SongPlayer; source: QueueItem }) {
  const t = useT('player');
  const [railOpen] = useRailOpen();
  const common = useT('common');
  const time = usePlaybackTime(player.clock);
  const queue = useQueueNavigation(source, player.restart);
  const credits = songCredits(source.title);
  useEndOfRun(player, time, queue.onEnded);
  useMediaSession(player, { title: credits.title, artist: credits.artist ?? common('appName'), artwork: MEDIA_ARTWORK }, queue);
  const progress = player.duration > 0 ? Math.min(1, time / player.duration) : 0;
  return (
    <section
      aria-label={t('mini.label')}
      className={`fixed inset-x-0 bottom-14 z-[var(--mw-z-dock)] border-t border-[var(--mw-border)] bg-[var(--mw-surface)] md:bottom-0 ${railOpen ? 'md:left-16 xl:left-56' : 'md:left-0'}`}
    >
      <div className="h-0.5 bg-[var(--mw-border)]" aria-hidden="true">
        <div className="h-full bg-[var(--mw-primary)]" style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="flex h-14 items-center gap-2 px-3">
        <Link
          href={playPath(source)}
          className="min-w-0 flex-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)]"
          aria-label={t('mini.open', { title: credits.title })}
        >
          <span className="block truncate text-sm font-medium" title={credits.title}>
            {credits.title}
          </span>
          <span className="flex gap-2 text-xs text-[var(--mw-text-muted)]">
            {credits.artist && <span className="truncate">{credits.artist}</span>}
            <span className="shrink-0 font-mono tabular-nums">
              {clock(time)} / {clock(player.duration)}
            </span>
          </span>
        </Link>
        <IconButton label={t('previous')} onClick={queue.previous} className="max-sm:hidden">
          <Icon name="prev" />
        </IconButton>
        <IconButton variant="filled" label={player.playing ? t('pause') : t('play')} onClick={player.toggle}>
          <Icon name={player.playing ? 'pause' : 'play'} />
        </IconButton>
        <IconButton label={t('next')} onClick={queue.next} disabled={!queue.hasNext}>
          <Icon name="next" />
        </IconButton>
      </div>
    </section>
  );
}
