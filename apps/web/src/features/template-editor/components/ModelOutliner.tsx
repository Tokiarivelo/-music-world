'use client';

import { useT } from '@/i18n';
import type { ModelBlock } from '@/xr/shapes/model-bake';
import { FOCUS } from '../consts/ui.consts';
import { MAX_OVERRIDES, overrideOf, patchOverride, resetOverrides } from '../lib/model-edit';
import { WorkspaceIcon } from './WorkspaceIcon';

export interface ModelOutlinerProps {
  /** Names of the meshes of the GLB, in file order (hidden ones included). */
  names: readonly string[];
  block: ModelBlock;
  /** Selected part names; the last one is the primary. */
  selection: readonly string[];
  onSelect(name: string, additive: boolean): void;
  onChange(block: ModelBlock): void;
}

/** The meshes of an authored model as a flat list: select (shift or ctrl adds), the eye hides one, reset goes back to the file. */
export function ModelOutliner({ names, block, selection, onSelect, onChange }: ModelOutlinerProps) {
  const t = useT('editor');
  const edited = Object.keys(block.overrides).length;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs opacity-70">{t('model.count', { count: names.length, edited })}</p>
      <ul role="listbox" aria-label={t('model.title')} aria-multiselectable className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
        {names.map((name) => {
          const picked = selection.includes(name);
          const o = overrideOf(block, name);
          const changed = name in block.overrides;
          return (
            <li key={name} role="option" aria-selected={picked} className="flex items-center gap-1">
              <button
                type="button"
                className={`min-w-0 flex-1 truncate rounded px-2 py-1 text-left text-sm ${FOCUS} ${picked ? 'bg-[var(--mw-accent)]/25 outline outline-1 outline-[var(--mw-accent)]' : 'hover:bg-white/5'} ${o.hidden ? 'opacity-50 line-through' : ''}`}
                onClick={(e) => onSelect(name, e.shiftKey || e.ctrlKey || e.metaKey)}
              >
                {name}
                {changed && !o.hidden && <span className="ml-2 text-xs opacity-60">{t('model.edited')}</span>}
              </button>
              <button
                type="button"
                className={`rounded p-1 hover:bg-white/10 ${FOCUS}`}
                aria-pressed={o.hidden}
                aria-label={t(o.hidden ? 'model.show' : 'model.hide', { name })}
                onClick={() => onChange(patchOverride(block, name, { hidden: !o.hidden }))}
              >
                <WorkspaceIcon name={o.hidden ? 'hide' : 'show'} size={16} />
              </button>
            </li>
          );
        })}
      </ul>
      {edited >= MAX_OVERRIDES && <p role="status" className="text-xs opacity-70">{t('model.limit', { max: MAX_OVERRIDES })}</p>}
      <p className="text-xs opacity-60">{t('model.note')}</p>
      <button type="button" className={`self-start rounded-full border border-white/30 px-3 py-1 text-sm hover:bg-white/10 disabled:opacity-40 ${FOCUS}`} disabled={edited === 0} onClick={() => onChange(resetOverrides(block))}>
        {t('model.resetAll')}
      </button>
    </div>
  );
}
