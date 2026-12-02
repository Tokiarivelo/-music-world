import type { Template } from '@/templates/generated';

/** The generated structures a template tunes itself (`generators`), for the review page: names of the groups with a value set. */
export function customisedGenerators(template: Pick<Template, 'generators'>): Array<'bridge' | 'land' | 'roads' | 'rail' | 'plan'> {
  const g = template.generators;
  if (!g) return [];
  const groups = (['bridge', 'land', 'roads', 'rail'] as const).filter((key) => g[key] && Object.values(g[key]!).some((v) => v !== null));
  return g.plan && g.plan !== 'ring' ? [...groups, 'plan'] : groups;
}
