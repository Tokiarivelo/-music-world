'use client';

import { useId, useMemo } from 'react';
import { Badge, Button, Icon, Segmented } from '@/components/ui';
import { MAX_PLACED, placedOf, type MapTool, type PlacedAppear } from '@/features/map-creator';
import { useT } from '@/i18n';
import type { Template } from '@/templates/generated';
import { CONTROL } from '../consts/ui.consts';
import { useKindLabel } from '../hooks/use-kind-label';
import type { PlacedEditing } from '../hooks/use-placed-editing';
import { kindChoices, SNAP_CHOICES } from '../lib/placed-kinds';
import { AppearSwitch } from './AppearSwitch';
import { PlacedInspector, type PlacedInspectorProps } from './PlacedInspector';
import { Section } from './fields/Section';

export interface PlacedPanelProps extends Omit<PlacedInspectorProps, 'kinds'> {
  template: Template;
  tool: MapTool;
  kind: string;
  snap: number;
  appear: PlacedAppear;
  editing: PlacedEditing;
  onTool(tool: MapTool): void;
  onKind(kind: string): void;
  onSnap(snap: number): void;
  onAppear(appear: PlacedAppear): void;
  onSelect(ids: string[]): void;
  /** Go to the Objects tab, where the cards to drag are. */
  onBrowse(): void;
}

/** The "Map" page: how to place (tool, object, snapping, when it appears), the list of what is placed, and its inspector. */
export function PlacedPanel(p: PlacedPanelProps) {
  const t = useT('maps');
  const e = useT('editor');
  const kindLabel = useKindLabel();
  const kinds = useMemo(() => kindChoices(p.template), [p.template]);
  const placed = placedOf(p.template);
  const kindId = useId();
  const snapId = useId();
  const full = placed.length >= MAX_PLACED;
  return (
    <>
      <Section
        title={e('placed.place')}
        help={e('placed.placeHelp')}
        actions={
          <span className="flex gap-1">
            <Button size="sm" variant="ghost" disabled={!p.editing.canUndo} onClick={p.editing.undo} aria-label={t('action.undo')}>
              <Icon name="undo" size={14} />
              <span className="sr-only min-[420px]:not-sr-only">{t('action.undo')}</span>
            </Button>
            <Button size="sm" variant="ghost" disabled={!p.editing.canRedo} onClick={p.editing.redo} aria-label={t('action.redo')}>
              <Icon name="redo" size={14} />
              <span className="sr-only min-[420px]:not-sr-only">{t('action.redo')}</span>
            </Button>
          </span>
        }
      >
        <Segmented
          label={t('tool.label')}
          value={p.tool}
          onChange={p.onTool}
          options={[
            { value: 'place', label: t('tool.place'), leading: <Icon name="plus" size={14} /> },
            { value: 'select', label: t('tool.select'), leading: <Icon name="pointer" size={14} /> },
          ]}
        />
        <label htmlFor={kindId} className="flex flex-col gap-1 text-xs font-medium">
          {t('kind')}
          <select id={kindId} className={CONTROL} value={p.kind} onChange={(ev) => p.onKind(ev.target.value)}>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {kindLabel(k)}
              </option>
            ))}
          </select>
        </label>
        <AppearSwitch value={p.appear} onChange={p.onAppear} showHelp />
        <label htmlFor={snapId} className="flex flex-col gap-1 text-xs font-medium">
          {t('snap')}
          <select id={snapId} className={CONTROL} value={p.snap} onChange={(ev) => p.onSnap(Number(ev.target.value))}>
            {SNAP_CHOICES.map((s) => (
              <option key={s} value={s}>
                {s === 0 ? t('snap.off') : `${s} m`}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-[var(--mw-text-muted)]">{p.tool === 'place' ? t('canvas.hint.place', { kind: kindLabel(p.kind) }) : t('canvas.hint.select')}</p>
      </Section>

      <Section
        title={e('placed.list')}
        help={e('placed.listHelp')}
        actions={<Badge tone={full ? 'danger' : 'neutral'}>{full ? t('full') : t('count', { count: placed.length, max: MAX_PLACED })}</Badge>}
      >
        {placed.length === 0 ? (
          <div className="flex flex-col items-start gap-2 rounded-[var(--mw-r-md)] border border-dashed border-[var(--mw-border-strong)] p-3">
            <p className="text-sm font-medium">{e('placed.empty.title')}</p>
            <p className="text-xs text-[var(--mw-text-muted)]">{e('placed.empty.body')}</p>
            <Button size="sm" variant="primary" onClick={p.onBrowse}>
              <Icon name="layers" size={14} />
              {e('placed.empty.action')}
            </Button>
          </div>
        ) : (
          <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto" aria-label={e('placed.list')}>
            {placed.map((o) => {
              const on = p.selection.includes(o.id);
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => p.onSelect([o.id])}
                    className={`flex w-full items-center justify-between gap-2 rounded-[var(--mw-r-sm)] border px-2 py-1.5 text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)] ${on ? 'border-[var(--mw-primary)] bg-[var(--mw-surface-2)]' : 'border-[var(--mw-border)] hover:bg-[var(--mw-surface-2)]'}`}
                  >
                    <span className="truncate font-medium">{kindLabel(o.kind)}</span>
                    <span className="shrink-0 font-mono tabular-nums text-[var(--mw-text-muted)]">
                      {o.x.toFixed(1)}, {o.z.toFixed(1)} · {e(o.appear === 'notes' ? 'placed.appear.notesShort' : 'placed.appear.startShort')}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title={e('placed.inspector')} help={e('placed.inspectorHelp')}>
        <PlacedInspector {...p} kinds={kinds} />
      </Section>
    </>
  );
}
