'use client';

import { useId } from 'react';
import { useT } from '@/i18n';
import type { ModelBlock } from '@/xr/shapes/model-bake';
import { paletteRoleOf } from '@/xr/shapes/model-bake';
import { CONTROL, FOCUS } from '../consts/ui.consts';
import { overrideOf, patchOverrides, resetOverrides } from '../lib/model-edit';
import { PART_ROLES } from '../lib/node-model';
import { Section } from './fields/Section';

const HEX = /^#[0-9a-fA-F]{6}$/;

export interface ModelInspectorProps {
  block: ModelBlock;
  /** Selected part names; the last one is the primary and shows its values. */
  selection: readonly string[];
  /** GLB material name of each part (`mw:<role>` follows the palette). */
  materials: Readonly<Record<string, string>>;
  onChange(block: ModelBlock): void;
}

/** Colour and reset of the selected model parts. Moving, turning and scaling are done with the gizmo. */
export function ModelInspector({ block, selection, materials, onChange }: ModelInspectorProps) {
  const t = useT('editor');
  const id = useId();
  const name = selection[selection.length - 1];
  if (!name) return <p className="text-sm opacity-70">{t('model.noSelection')}</p>;
  const o = overrideOf(block, name);
  const material = materials[name] ?? '';
  const role = paletteRoleOf(material);
  return (
    <Section title={t('model.selected', { name })}>
      <p className="text-xs opacity-70">
        {material ? t('model.material', { name: material }) : null}
        {role ? ` · ${t('model.followsPalette')}` : null}
      </p>
      <p className="text-xs opacity-70">{t('model.scale', { value: (o.scale ?? 1).toFixed(2) })}</p>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-role`} className="text-xs opacity-80">{t('model.colorRole')}</label>
        <select
          id={`${id}-role`}
          className={CONTROL}
          value={o.colorRole ?? ''}
          onChange={(e) => onChange(patchOverrides(block, selection, { colorRole: (e.target.value || null) as (typeof PART_ROLES)[number] | null }))}
        >
          <option value="">{t('model.roleKeep')}</option>
          {PART_ROLES.map((r) => (
            <option key={r} value={r}>{t(`role.${r}`)}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-hex`} className="text-xs opacity-80">{t('model.color')}</label>
        <div className="flex items-center gap-2">
          <input
            id={`${id}-hex`}
            type="color"
            className={`h-8 w-10 rounded border border-white/20 bg-transparent ${FOCUS}`}
            value={o.color && HEX.test(o.color) ? o.color : '#888888'}
            onChange={(e) => onChange(patchOverrides(block, selection, { color: e.target.value }))}
          />
          <button type="button" className={`rounded-full border border-white/30 px-3 py-1 text-xs hover:bg-white/10 disabled:opacity-40 ${FOCUS}`} disabled={!o.color} onClick={() => onChange(patchOverrides(block, selection, { color: null }))}>
            {t('model.colorClear')}
          </button>
        </div>
      </div>
      <button type="button" className={`self-start rounded-full border border-white/30 px-3 py-1 text-sm hover:bg-white/10 ${FOCUS}`} onClick={() => onChange(resetOverrides(block, selection))}>
        {t('model.resetPart')}
      </button>
    </Section>
  );
}
