import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlaylistEntry } from '@/features/playlist';
import { useQueue } from '@/features/queue';
import { I18nProvider } from '@/i18n';
import { SongList } from './SongList';

afterEach(cleanup);

const entry = (id: string, title: string, over: Partial<PlaylistEntry> = {}): PlaylistEntry => ({
  id,
  ownerId: null,
  title,
  durationSec: 125,
  key: 'A minor',
  tempoBpm: 120,
  templateRef: null,
  planRef: null,
  addedAt: 1,
  lastPlayedAt: null,
  plays: 2,
  ...over,
});

const renderList = (entries: PlaylistEntry[], onRemove = vi.fn()) =>
  render(
    <I18nProvider locale="en">
      <SongList entries={entries} onRemove={onRemove} />
    </I18nProvider>,
  );

describe('SongList', () => {
  it('lists songs with a play link carrying the chosen world and mono duration', () => {
    renderList([entry('p1', 'First', { templateRef: 'abc' })]);
    expect(screen.getByRole('link', { name: 'Play First' }).getAttribute('href')).toBe('/play/p1?template=abc');
    expect(screen.getByText('2:05')).toBeTruthy();
  });

  it('removes a song and switches to the grid view', () => {
    const onRemove = vi.fn();
    renderList([entry('p1', 'First')], onRemove);
    fireEvent.click(screen.getByRole('button', { name: 'Remove First from the library' }));
    expect(onRemove).toHaveBeenCalledWith('p1');
    fireEvent.click(screen.getByRole('radio', { name: 'Grid' }));
    expect(screen.getByRole('link', { name: 'Play First' })).toBeTruthy();
  });

  it('queues a song to play next', () => {
    useQueue.setState({ current: null, upNext: [], history: [] });
    renderList([entry('p1', 'First', { templateRef: 'abc' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Play First next' }));
    expect(useQueue.getState().upNext).toEqual([{ id: 'p1', title: 'First', templateRef: 'abc', planRef: null }]);
  });
});
