import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { stored } from '../test-fixtures';
import { categoryCounts, filterTemplates, STORE_CATEGORIES, STORE_SORTS } from './store-filter';

const named = (id: string, name: string, over: Parameters<typeof stored>[0] = {}) =>
  stored({ id, template: { ...stored().template, id: `t-${id}`, name }, ...over });

const items = [
  named('a', 'Neon Nocturne', { featured: true, publishedAt: '2026-11-01T00:00:00Z' }),
  named('b', 'Ghost Town', { author: { displayName: 'Élodie' }, publishedAt: '2026-11-20T00:00:00Z' }),
  named('c', 'Aurora Night', {
    publishedAt: '2026-11-10T00:00:00Z',
    template: { ...stored().template, id: 't-c', name: 'Aurora Night', meta: { generatedBy: { provider: 'muse', model: 'x', promptVersion: '1' } } },
  }),
];

describe('filterTemplates', () => {
  it('filters by category', () => {
    expect(filterTemplates(items, { category: 'featured', query: '', sort: 'featured' }).map((i) => i.id)).toEqual(['a']);
    expect(filterTemplates(items, { category: 'community', query: '', sort: 'featured' }).map((i) => i.id)).toEqual(['b', 'c']);
    expect(filterTemplates(items, { category: 'ai', query: '', sort: 'featured' }).map((i) => i.id)).toEqual(['c']);
  });

  it('searches name and author, ignoring case and accents', () => {
    expect(filterTemplates(items, { category: 'all', query: 'elodie', sort: 'featured' }).map((i) => i.id)).toEqual(['b']);
    expect(filterTemplates(items, { category: 'all', query: 'NIGHT aurora', sort: 'featured' }).map((i) => i.id)).toEqual(['c']);
  });

  it('sorts featured first, by newest, or by name', () => {
    expect(filterTemplates(items, { category: 'all', query: '', sort: 'newest' }).map((i) => i.id)).toEqual(['b', 'c', 'a']);
    expect(filterTemplates(items, { category: 'all', query: '', sort: 'name' }).map((i) => i.id)).toEqual(['c', 'b', 'a']);
    expect(filterTemplates(items, { category: 'all', query: '', sort: 'featured' })[0]!.id).toBe('a');
  });

  it('counts each category', () => {
    expect(categoryCounts(items)).toEqual({ all: 3, featured: 1, community: 2, ai: 1 });
  });

  it('property: the result is a subset of the input, without duplicates, and the input is untouched', () => {
    fc.assert(
      fc.property(
        fc.subarray(items),
        fc.constantFrom(...STORE_CATEGORIES),
        fc.constantFrom(...STORE_SORTS),
        fc.string({ maxLength: 6 }),
        (list, category, sort, query) => {
          const before = list.map((i) => i.id);
          const out = filterTemplates(list, { category, sort, query });
          expect(list.map((i) => i.id)).toEqual(before);
          expect(new Set(out.map((i) => i.id)).size).toBe(out.length);
          for (const item of out) expect(list).toContain(item);
        },
      ),
    );
  });
});
