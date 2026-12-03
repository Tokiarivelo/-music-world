import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlaylistEntry } from '@/features/playlist';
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
});
