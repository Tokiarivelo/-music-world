import { describe, expect, it } from 'vitest';
import { playPath } from '../components/PlaylistPage';
import { readPlaylist, recordPlay } from './playlist-store';

describe('the plan travels with the song (14-base-plans 3.2)', () => {
  it('playPath carries the template and the plan, and nothing when there is none', () => {
    expect(playPath({ id: 'demo', templateRef: null })).toBe('/play/demo');
    expect(playPath({ id: 'demo', templateRef: 'abc', planRef: null })).toBe('/play/demo?template=abc');
    expect(playPath({ id: 'p1', templateRef: 'abc', planRef: 'citadel' })).toBe('/play/p1?template=abc&plan=citadel');
    expect(playPath({ id: 'p1', templateRef: null, planRef: 'island' })).toBe('/play/p1?plan=island');
  });

  it('a play records the plan, and an unknown stored plan is dropped on read', () => {
    const list = recordPlay([], 'p1', null, { title: 'Song', templateRef: 'abc', planRef: 'hamlet' }, 1);
    expect(list[0]!.planRef).toBe('hamlet');
    const stored = JSON.stringify([{ ...list[0], planRef: 'nonsense' }, { ...list[0], id: 'old', planRef: undefined }]);
    const read = readPlaylist({ getItem: () => stored });
    expect(read.map((e) => e.planRef)).toEqual([null, null]);
  });
});
