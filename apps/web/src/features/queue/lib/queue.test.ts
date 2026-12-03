import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  advance,
  back,
  EMPTY_QUEUE,
  enqueue,
  playNext,
  queueIds,
  setCurrent,
  type QueueItem,
  type QueueState,
  type RepeatMode,
} from './queue';

const item = (id: string): QueueItem => ({ id, title: id, templateRef: null, planRef: null });

const stateOf = (current: string | null, upNext: string[], history: string[], shuffle = false, repeat: RepeatMode = 'off'): QueueState => ({
  current: current ? item(current) : null,
  upNext: upNext.map(item),
  history: history.map(item),
  shuffle,
  repeat,
});

const idArb = fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f');
const stateArb = fc
  .tuple(fc.uniqueArray(idArb, { maxLength: 6 }), fc.boolean(), fc.constantFrom<RepeatMode>('off', 'all', 'one'))
  .chain(([ids, shuffle, repeat]) =>
    fc.tuple(fc.integer({ min: 0, max: ids.length }), fc.integer({ min: 0, max: ids.length })).map(([a, b]) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      const current = ids[lo] ?? null;
      return stateOf(current, ids.slice(lo + 1, hi + 1 > ids.length ? ids.length : hi + 1), ids.slice(0, lo), shuffle, repeat);
    }),
  );

const sorted = (state: QueueState): string[] => queueIds(state).sort();

describe('queue model', () => {
  it('setCurrent moves the previous song to the history and removes the new one from up next', () => {
    const next = setCurrent(stateOf('a', ['b', 'c'], []), item('b'));
    expect(next.current?.id).toBe('b');
    expect(next.upNext.map((i) => i.id)).toEqual(['c']);
    expect(next.history.map((i) => i.id)).toEqual(['a']);
  });

  it('play next goes first, enqueue goes last, neither duplicates the playing song', () => {
    let s = stateOf('a', ['b'], []);
    s = playNext(s, item('c'));
    s = enqueue(s, item('d'));
    s = enqueue(s, item('a'));
    expect(s.upNext.map((i) => i.id)).toEqual(['c', 'b', 'd']);
  });

  it('advance follows up next, then ends (off) or starts again (all)', () => {
    const off = advance(stateOf('a', ['b'], []), () => 0);
    expect(off.item?.id).toBe('b');
    expect(advance(off.state, () => 0).item).toBeNull();
    const all = advance(stateOf('b', [], ['a'], false, 'all'), () => 0);
    expect(all.item?.id).toBe('a');
    expect(all.state.upNext).toEqual([]);
  });

  it('repeat one keeps the song; back returns the last played one', () => {
    expect(advance(stateOf('a', ['b'], [], false, 'one'), () => 0).item?.id).toBe('a');
    const prev = back(stateOf('b', ['c'], ['a']));
    expect(prev.item?.id).toBe('a');
    expect(prev.state.upNext.map((i) => i.id)).toEqual(['b', 'c']);
    expect(back(stateOf('a', [], [])).item).toBeNull();
  });

  it('property: advance and back never lose or duplicate a song', () => {
    fc.assert(
      fc.property(stateArb, fc.integer({ min: 0, max: 10 }), fc.array(fc.boolean(), { maxLength: 8 }), (start, seed, moves) => {
        let state = start;
        const before = sorted(start);
        for (const forward of moves) {
          state = (forward ? advance(state, (n) => seed % n) : back(state)).state;
          expect(sorted(state)).toEqual(before);
          expect(new Set(queueIds(state)).size).toBe(queueIds(state).length);
        }
      }),
    );
  });

  it('property: play next and enqueue keep every id once', () => {
    fc.assert(
      fc.property(stateArb, fc.array(fc.tuple(fc.boolean(), idArb), { maxLength: 8 }), (start, adds) => {
        let state = start;
        for (const [first, id] of adds) state = first ? playNext(state, item(id)) : enqueue(state, item(id));
        expect(new Set(queueIds(state)).size).toBe(queueIds(state).length);
      }),
    );
  });
});
