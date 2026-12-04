'use client';

import { FOCUS_RING } from '@/components/ui';
import { useT } from '@/i18n';
import type { Zone } from '../consts/template-editor.consts';
import { applyZonePreset, presetOf, ZONE_PRESETS, zoneRect, type ZonePreset } from '../lib/zone-model';

const SIZE = 36;

interface ZonePresetGridProps {
  zone: Zone;
  /** Accessible name of the group (already translated). */
  label: string;
  color: string;
  onPick(preset: ZonePreset): void;
}

/** The six quick placements as small maps of the plate: far side on top, the highlighted part is where the zone goes. */
export function ZonePresetGrid({ zone, label, color, onPick }: ZonePresetGridProps) {
  const t = useT('editor');
  const current = presetOf(zone);
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {ZONE_PRESETS.map((preset) => {
        const r = zoneRect(applyZonePreset(zone, preset), SIZE);
        const on = current === preset;
        return (
          <button
            key={preset}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onPick(preset)}
            className={`${FOCUS_RING} flex flex-col items-center gap-1 rounded-[var(--mw-r-sm)] border p-1.5 text-[11px] leading-tight transition-colors duration-[var(--mw-dur-fast)] ${
              on ? 'border-[var(--mw-primary)] bg-[var(--mw-surface-2)] text-[var(--mw-text)]' : 'border-[var(--mw-border)] text-[var(--mw-text-muted)] hover:bg-[var(--mw-surface-2)]'
            }`}
          >
            <svg aria-hidden="true" viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-9 w-9">
              <rect x="0.5" y="0.5" width={SIZE - 1} height={SIZE - 1} rx="3" fill="none" stroke="currentColor" strokeOpacity="0.5" />
              <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={color} fillOpacity="0.55" stroke={color} />
            </svg>
            <span className="text-center">{t(`zone.preset.${preset}`)}</span>
          </button>
        );
      })}
    </div>
  );
}
