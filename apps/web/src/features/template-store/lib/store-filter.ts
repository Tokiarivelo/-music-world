import type { StoreTemplate } from '@/templates/generated';

/** Store categories that the data can tell apart (the API has no tags or moods yet). */
export const STORE_CATEGORIES = ['all', 'featured', 'community', 'ai'] as const;
export type StoreCategory = (typeof STORE_CATEGORIES)[number];

export const STORE_SORTS = ['featured', 'newest', 'name'] as const;
export type StoreSort = (typeof STORE_SORTS)[number];

export interface StoreFilter {
  category: StoreCategory;
  /** Free text on the template name and the author name. */
  query: string;
  sort: StoreSort;
}

const isAi = (item: StoreTemplate): boolean => item.template.meta?.generatedBy != null;

export function inCategory(item: StoreTemplate, category: StoreCategory): boolean {
  if (category === 'featured') return item.featured;
  if (category === 'community') return !item.featured;
  if (category === 'ai') return isAi(item);
  return true;
}

const normalise = (text: string): string => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const time = (item: StoreTemplate): number => Date.parse(item.publishedAt ?? item.createdAt) || 0;

/** The items of a category matching the query, sorted; never mutates the input. Ties keep the API order. */
export function filterTemplates(items: readonly StoreTemplate[], filter: StoreFilter): StoreTemplate[] {
  const words = normalise(filter.query).split(/\s+/).filter(Boolean);
  const kept = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => inCategory(item, filter.category))
    .filter(({ item }) => {
      if (words.length === 0) return true;
      const text = normalise(`${item.template.name} ${item.author.displayName}`);
      return words.every((w) => text.includes(w));
    });
  const order = (a: { item: StoreTemplate; index: number }, b: { item: StoreTemplate; index: number }): number => {
    if (filter.sort === 'newest') return time(b.item) - time(a.item) || a.index - b.index;
    if (filter.sort === 'name') return a.item.template.name.localeCompare(b.item.template.name) || a.index - b.index;
    return Number(b.item.featured) - Number(a.item.featured) || a.index - b.index;
  };
  return kept.sort(order).map(({ item }) => item);
}

/** How many items each category holds (for the category list). */
export function categoryCounts(items: readonly StoreTemplate[]): Record<StoreCategory, number> {
  const counts = { all: 0, featured: 0, community: 0, ai: 0 } satisfies Record<StoreCategory, number>;
  for (const item of items) for (const c of STORE_CATEGORIES) if (inCategory(item, c)) counts[c]++;
  return counts;
}
