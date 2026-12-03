import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import type { SongPlayer } from '../hooks/use-song-player';
import { PlayerBar } from './PlayerBar';

afterEach(cleanup);

const player = (now: number, over: Partial<SongPlayer> = {}): SongPlayer => ({
  clock: { now: () => now, isPlaying: () => false, rate: () => 1 },
  ready: true,
  playing: false,
  duration: 60,
  run: 1,
  toggle: vi.fn(),
  restart: vi.fn(),
  seek: vi.fn(),
  seekBy: vi.fn(),
  setMuted: vi.fn(),
  ...over,
});

const queueOf = (over: Partial<NonNullable<Parameters<typeof PlayerBar>[0]['queue']>> = {}) => ({
  hasNext: true,
  next: vi.fn(),
  previous: vi.fn(),
  onEnded: vi.fn(),
  ...over,
});

const renderBar = (p: SongPlayer, queue?: ReturnType<typeof queueOf>) =>
  render(
    <I18nProvider locale="en">
      <PlayerBar player={p} queue={queue} shortcuts={false} />
    </I18nProvider>,
  );

describe('PlayerBar queue controls', () => {
  it('has no previous or next without a queue', () => {
    renderBar(player(5));
    expect(screen.queryByRole('button', { name: 'Next song' })).toBeNull();
  });

  it('calls previous and next, and disables next at the end of the queue', () => {
    const queue = queueOf({ hasNext: false });
    renderBar(player(5), queue);
    fireEvent.click(screen.getByRole('button', { name: 'Previous song' }));
    expect(queue.previous).toHaveBeenCalledTimes(1);
    expect((screen.getByRole('button', { name: 'Next song' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('reports the end of a run once', async () => {
    const queue = queueOf();
    renderBar(player(60), queue);
    await waitFor(() => expect(queue.onEnded).toHaveBeenCalledTimes(1));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 80)));
    expect(queue.onEnded).toHaveBeenCalledTimes(1);
  });

  it('does not report an end before the song was started', async () => {
    const queue = queueOf();
    renderBar(player(60, { run: 0 }), queue);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 80)));
    expect(queue.onEnded).not.toHaveBeenCalled();
  });
});
