'use client';

import { useId } from 'react';
import { Button, Icon } from '@/components/ui';
import { MAX_PLACED, placedOf, type PlacedObject } from '@/features/map-creator';
import { useT } from '@/i18n';
import type { Template } from '@/templates/generated';
import { CONTROL } from '../consts/ui.consts';
import { useKindLabel } from '../hooks/use-kind-label';
import { AppearSwitch } from './AppearSwitch';
import { PlacedField } from './PlacedField';

export interface PlacedInspectorProps {
  template: Template;
  kinds: readonly string[];
  selection: readonly string[];
  onSelectAll(): void;
  onDelete(): void;
  onCopy(): void;
  onArray(count: number, step: number, axis: 'x' | 'z'): void;
  onEdit(change: Partial<Omit<PlacedObject, 'id'>>): void;
  onReplaceKind(kind: string): void;
}

/** The selected placed object(s): kind, place, turn, size, colour, when it appears, copy, array and delete. */
export function PlacedInspector(p: PlacedInspectorProps) {
  const t = useT('maps');
  const e = useT('editor');
  const kindLabel = useKindLabel();
  const placed = placedOf(p.template);
  const one = p.selection.length === 1 ? (placed.find((o) => o.id === p.selection[0]) ?? null) : null;
  const editKindId = useId();
  const arrayCount = useId();
  const arrayStep = useId();
  const none = p.selection.length === 0;
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="text-sm font-medium">
        {none ? t('selection.none') : one ? t('selection.one', { id: one.id }) : t('selection.count', { count: p.selection.length })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={p.onSelectAll} disabled={placed.length === 0}>
          {t('action.selectAll')}
        </Button>
        <Button size="sm" onClick={p.onCopy} disabled={none || placed.length >= MAX_PLACED}>
          <Icon name="copy" size={14} />
          {t('action.copy')}
        </Button>
        <Button size="sm" onClick={p.onDelete} disabled={none}>
          <Icon name="trash" size={14} />
          {t('action.delete')}
        </Button>
      </div>
      {none && <p className="text-xs text-[var(--mw-text-muted)]">{e('placed.selectHint')}</p>}
      {!none && (
        <label htmlFor={editKindId} className="flex flex-col gap-1 text-xs font-medium">
          {t('field.kind')}
          <select id={editKindId} className={CONTROL} value={one?.kind ?? ''} onChange={(ev) => p.onReplaceKind(ev.target.value)}>
            {one ? null : (
              <option value="" disabled>
                …
              </option>
            )}
            {p.kinds.map((k) => (
              <option key={k} value={k}>
                {kindLabel(k)}
              </option>
            ))}
          </select>
        </label>
      )}
      {one && (
        <>
          <div className="flex gap-2">
            <PlacedField label={t('field.x')} value={one.x} min={-64} max={64} step={0.1} onChange={(v) => p.onEdit({ x: v })} />
            <PlacedField label={t('field.z')} value={one.z} min={-64} max={64} step={0.1} onChange={(v) => p.onEdit({ z: v })} />
          </div>
          <div className="flex gap-2">
            <PlacedField label={t('field.yaw')} value={one.yaw} min={-180} max={180} step={1} onChange={(v) => p.onEdit({ yaw: v })} />
            <PlacedField label={t('field.scale')} value={one.scale} min={0.2} max={5} step={0.1} onChange={(v) => p.onEdit({ scale: v })} />
            <PlacedField label={t('field.variant')} value={one.variant} min={0} max={15} step={1} onChange={(v) => p.onEdit({ variant: v })} />
          </div>
          <AppearSwitch value={one.appear} onChange={(appear) => p.onEdit({ appear })} showHelp />
          <div className="flex items-end gap-2">
            <label className="flex flex-col gap-1 text-xs font-medium">
              {t('field.color')}
              <input type="color" className="h-8 w-14 rounded-[var(--mw-r-sm)] border border-[var(--mw-border-strong)] bg-transparent" value={one.color ?? '#ffffff'} onChange={(ev) => p.onEdit({ color: ev.target.value })} />
            </label>
            <Button size="sm" disabled={one.color === null} onClick={() => p.onEdit({ color: null })}>
              {t('action.clearColor')}
            </Button>
          </div>
          <form
            className="flex flex-wrap items-end gap-2 rounded-[var(--mw-r-sm)] border border-[var(--mw-border)] p-2"
            onSubmit={(ev) => {
              ev.preventDefault();
              const f = new FormData(ev.currentTarget);
              p.onArray(Number(f.get('count')), Number(f.get('step')), f.get('axis') === 'z' ? 'z' : 'x');
            }}
          >
            <div className="flex w-16 flex-col gap-1">
              <label htmlFor={arrayCount} className="text-xs font-medium">
                {t('array.count')}
              </label>
              <input id={arrayCount} name="count" type="number" min={1} max={50} defaultValue={3} className={CONTROL} />
            </div>
            <div className="flex w-20 flex-col gap-1">
              <label htmlFor={arrayStep} className="text-xs font-medium">
                {t('array.step')}
              </label>
              <input id={arrayStep} name="step" type="number" min={0.2} max={20} step={0.1} defaultValue={2} className={CONTROL} />
            </div>
            <select name="axis" aria-label={t('array.axis')} className={CONTROL} defaultValue="x">
              <option value="x">{t('array.x')}</option>
              <option value="z">{t('array.z')}</option>
            </select>
            <Button size="sm" type="submit">
              {t('action.array')}
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
