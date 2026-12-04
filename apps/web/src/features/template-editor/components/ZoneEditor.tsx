'use client';

import { Icon, IconButton } from '@/components/ui';
import { useT } from '@/i18n';
import type { Zone } from '../consts/template-editor.consts';
import { useKindLabel } from '../hooks/use-kind-label';
import type { SectionProps } from '../interfaces/section.types';
import { removeZone, setZoneBound, updateZone, type ZoneBound } from '../lib/editor-model';
import { firstError } from '../lib/editor-validate';
import type { InventoryObject } from '../lib/inventory-model';
import { applyZonePreset, coveragePercent, zoneColor, zonePlace } from '../lib/zone-model';
import { KindSelect } from './KindSelect';
import { KindThumb } from './KindThumb';
import { NumberInput } from './fields/NumberInput';
import { ZonePresetGrid } from './ZonePresetGrid';

const BOUNDS: readonly ZoneBound[] = ['xMin', 'xMax', 'zMin', 'zMax'];

interface ZoneEditorProps extends SectionProps {
  index: number;
  zone: Zone;
  objects: readonly InventoryObject[];
  selected: boolean;
  onSelect(): void;
  /** The pointer or the focus is on this card (true) or left it (false): the world outlines the zone meanwhile. */
  onPoint(on: boolean): void;
}

/** One zone as a card: colour swatch, plain-language name, thumbnail of its object, area presets, coverage, exact edges. */
export function ZoneEditor({ draft, errors, update, index, zone, objects, selected, onSelect, onPoint }: ZoneEditorProps) {
  const t = useT('editor');
  const kindLabel = useKindLabel();
  const n = index + 1;
  const color = zoneColor(index);
  const name = t('zone.name', { kind: kindLabel(zone.kind), where: t(`zone.where.${zonePlace(zone)}`) });
  return (
    <li
      aria-label={name}
      onMouseEnter={() => onPoint(true)}
      onMouseLeave={() => onPoint(false)}
      onFocusCapture={() => onPoint(true)}
      onBlurCapture={() => onPoint(false)}
      className={`flex flex-col gap-3 rounded-[var(--mw-r-md)] border bg-[var(--mw-surface-2)] p-3 transition-colors duration-[var(--mw-dur-fast)] ${selected ? 'border-[var(--mw-primary)]' : 'border-[var(--mw-border)]'}`}
    >
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="h-14 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        <KindThumb template={draft} objects={objects} kind={zone.kind} />
        <button type="button" aria-pressed={selected} onClick={onSelect} className="flex min-w-0 flex-1 flex-col text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)]">
          <span className="truncate text-sm font-semibold">{name}</span>
          <span className="text-xs text-[var(--mw-text-muted)]">{t('zone.title', { n })} · {t('zone.covers', { percent: coveragePercent(zone) })}</span>
        </button>
        <IconButton label={t('zone.remove', { n })} size="sm" onClick={() => update((d) => removeZone(d, index))}>
          <Icon name="trash" size={16} />
        </IconButton>
      </div>
      <KindSelect
        label={`${t('zone.title', { n })} · ${t('zone.kind')}`}
        value={zone.kind}
        hint={t('zone.hint.kind')}
        recipes={draft.recipes}
        error={firstError(errors, `zones.${index}.kind`)}
        onChange={(kind) => update((d) => updateZone(d, index, (z) => ({ ...z, kind })))}
      />
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium">{t('zone.preset')}</span>
        <ZonePresetGrid zone={zone} label={t('zone.presetGroup', { n })} color={color} onPick={(p) => update((d) => updateZone(d, index, (z) => applyZonePreset(z, p)))} />
      </div>
      <details className="group">
        <summary className="cursor-pointer text-xs font-medium text-[var(--mw-primary-text)]">{t('zone.edges')}</summary>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {BOUNDS.map((bound) => (
            <NumberInput
              key={bound}
              label={`${t('zone.title', { n })} · ${t(`zone.${bound}`)}`}
              field="zone.bound"
              hint={t(`zone.hint.${bound}`)}
              value={zone[bound]}
              error={firstError(errors, `zones.${index}.${bound}`)}
              onChange={(v) => update((d) => setZoneBound(d, index, bound, v))}
            />
          ))}
        </div>
      </details>
    </li>
  );
}
