'use client';

import { useId } from 'react';
import { useT } from '@/i18n';
import type { ModelBlock } from '@/xr/shapes/model-bake';
import { CONTROL, FOCUS } from '../consts/ui.consts';
import { MORPH_MAX, MORPH_MIN, patchModelSettings, resetModelSettings, setMorph } from '../lib/model-edit';
import { Section } from './fields/Section';

const HEX = /^#[0-9a-fA-F]{6}$/;
const AXES = ['x', 'y', 'z'] as const;

export interface ModelSettingsProps {
  block: ModelBlock;
  /** Names of the shape keys of the file (`ModelParts.morphNames`). */
  morphNames: readonly string[];
  /** Names of the anchors of the file, shown as handles in the viewport. */
  anchorNames?: readonly string[];
  onChange(block: ModelBlock): void;
}

/** The model as a whole: scale, turn, tint and one slider per shape key. Part edits are in `ModelInspector`. */
export function ModelSettings({ block, morphNames, anchorNames = [], onChange }: ModelSettingsProps) {
  const t = useT('editor');
  const id = useId();
  const rotation = block.rotation ?? { x: 0, y: 0, z: 0 };
  return (
    <Section title={t('model.settings')}>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-scale`} className="text-xs opacity-80">{t('model.globalScale', { value: block.scale.toFixed(2) })}</label>
        <input id={`${id}-scale`} type="range" min={0.1} max={4} step={0.05} value={block.scale} onChange={(e) => onChange(patchModelSettings(block, { scale: Number(e.target.value) }))} />
      </div>
      {AXES.map((axis) => (
        <div key={axis} className="flex flex-col gap-1">
          <label htmlFor={`${id}-rot-${axis}`} className="text-xs opacity-80">{t(`model.rotation.${axis}`, { value: Math.round(rotation[axis]) })}</label>
          <input id={`${id}-rot-${axis}`} type="range" min={-180} max={180} step={5} value={rotation[axis]} onChange={(e) => onChange(patchModelSettings(block, { rotation: { ...rotation, [axis]: Number(e.target.value) } }))} />
        </div>
      ))}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-tint`} className="text-xs opacity-80">{t('model.tint')}</label>
        <div className="flex items-center gap-2">
          <input id={`${id}-tint`} type="color" className={`h-8 w-10 rounded border border-white/20 bg-transparent ${FOCUS}`} value={block.tint && HEX.test(block.tint) ? block.tint : '#ffffff'} onChange={(e) => onChange(patchModelSettings(block, { tint: e.target.value }))} />
          <button type="button" className={`rounded-full border border-white/30 px-3 py-1 text-xs hover:bg-white/10 disabled:opacity-40 ${FOCUS}`} disabled={!block.tint} onClick={() => onChange(patchModelSettings(block, { tint: null }))}>
            {t('model.tintClear')}
          </button>
        </div>
      </div>
      {morphNames.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-xs opacity-80">{t('model.morphs')}</legend>
          {morphNames.map((name) => {
            const weight = block.morphs?.[name] ?? 0;
            return (
              <div key={name} className="flex flex-col gap-1">
                <label htmlFor={`${id}-m-${name}`} className="text-xs opacity-80">{t('model.morph', { name, value: weight.toFixed(2) })}</label>
                <input id={`${id}-m-${name}`} type="range" min={MORPH_MIN} max={MORPH_MAX} step={0.05} value={weight} className={CONTROL} onChange={(e) => onChange(setMorph(block, name, Number(e.target.value)))} />
              </div>
            );
          })}
        </fieldset>
      )}
      {anchorNames.length > 0 && <p className="text-xs opacity-70">{t('model.anchors', { names: anchorNames.join(', ') })}</p>}
      <button type="button" className={`self-start rounded-full border border-white/30 px-3 py-1 text-sm hover:bg-white/10 ${FOCUS}`} onClick={() => onChange(resetModelSettings(block))}>
        {t('model.resetSettings')}
      </button>
    </Section>
  );
}
