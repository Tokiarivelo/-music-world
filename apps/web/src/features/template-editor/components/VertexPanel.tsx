'use client';

import { useId } from 'react';
import { useT } from '@/i18n';
import type { Falloff } from '@/xr/shapes/mesh-edit';
import { BUTTON, CONTROL } from '../consts/ui.consts';
import type { MeshBudget } from '../lib/budget-model';
import { VERTEX_RADIUS_MAX, type VertexSettings } from '../lib/vertex-edit';
import { Section } from './fields/Section';

const FALLOFFS: readonly Falloff[] = ['smooth', 'linear', 'none'];

export interface VertexPanelProps {
  /** The vertex tool is on: vertices are drawn, picked and moved. */
  active: boolean;
  settings: VertexSettings;
  selectedCount: number;
  /** Live triangles of the mesh and of the whole recipe against its budget. */
  budget?: MeshBudget;
  onToggle(): void;
  onSettings(next: VertexSettings): void;
  onClear(): void;
}

/** Soft vertex edit of a mesh node: on / off, how far a move reaches, how it fades, and the x mirror. */
export function VertexPanel({ active, settings, selectedCount, budget, onToggle, onSettings, onClear }: VertexPanelProps) {
  const t = useT('editor');
  const id = useId();
  return (
    <Section title={t('vertex.title')}>
      <button type="button" className={BUTTON} aria-pressed={active} onClick={onToggle}>
        {t(active ? 'vertex.stop' : 'vertex.start')}
      </button>
      {active && (
        <>
          <p className="text-xs opacity-70">{t('vertex.hint', { count: selectedCount })}</p>
          {budget && (
            <p role="status" className={`text-xs ${budget.allowed ? 'opacity-70' : 'font-semibold text-red-400'}`}>
              {t(budget.allowed ? 'vertex.budget' : 'vertex.overBudget', { mesh: budget.meshTriangles, total: budget.triangles, max: budget.max })}
            </p>
          )}
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-radius`} className="text-xs opacity-80">{t('vertex.radius', { value: settings.radius.toFixed(2) })}</label>
            <input id={`${id}-radius`} type="range" min={0} max={VERTEX_RADIUS_MAX} step={0.01} value={settings.radius} className={CONTROL} onChange={(e) => onSettings({ ...settings, radius: Number(e.target.value) })} />
          </div>
          <label className="flex flex-col gap-1 text-xs opacity-80">
            {t('vertex.falloff')}
            <select className={CONTROL} value={settings.falloff} onChange={(e) => onSettings({ ...settings, falloff: e.target.value as Falloff })}>
              {FALLOFFS.map((f) => (
                <option key={f} value={f}>{t(`vertex.falloff.${f}`)}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={settings.symmetry} onChange={(e) => onSettings({ ...settings, symmetry: e.target.checked })} />
            {t('vertex.symmetry')}
          </label>
          <button type="button" className={BUTTON} disabled={selectedCount === 0} onClick={onClear}>
            {t('vertex.clear')}
          </button>
        </>
      )}
    </Section>
  );
}
