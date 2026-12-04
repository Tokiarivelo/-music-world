'use client';

import { Icon } from '@/components/ui';
import type { Template } from '@/templates/generated';
import type { InventoryObject } from '../lib/inventory-model';
import { ObjectThumb } from './ObjectThumb';

/** The thumbnail of an object kind of the template, or a neutral cube when the kind is not drawn from this template. */
export function KindThumb({ template, objects, kind }: { template: Template; objects: readonly InventoryObject[]; kind: string }) {
  const object = objects.find((o) => o.kind === kind);
  if (object) return <ObjectThumb template={template} object={object} />;
  return (
    <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-[var(--mw-r-sm)] border border-[var(--mw-border)] text-[var(--mw-text-muted)]">
      <Icon name="cube" size={22} />
    </span>
  );
}
