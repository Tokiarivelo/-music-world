import type { Template } from '@/templates/generated';
import { templateObjects } from './inventory-model';

/** Kinds every map can place besides what its template uses. */
const BASIC_KINDS = ['tree', 'conifer', 'bush', 'building', 'car', 'crystal', 'spike', 'cloud'] as const;
export const SNAP_CHOICES = [0, 0.5, 1, 2] as const;

/** What the place tool and the "Kind" field offer: the template's own objects first, then the basic shapes. */
export function kindChoices(template: Template): string[] {
  return [...new Set([...templateObjects(template).map((o) => o.kind as string), ...BASIC_KINDS])];
}
