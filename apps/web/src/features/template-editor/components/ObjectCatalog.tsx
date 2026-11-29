'use client';

import { useMemo, useState } from 'react';
import { useT } from '@/i18n';
import type { Template } from '@/templates/generated';
import { BUILTIN_KINDS, STEMS } from '../consts/template-editor.consts';
import { BUTTON, CONTROL } from '../consts/ui.consts';
import { addObject, catalogObjects, MAX_SCENERY_COUNT, type CatalogGroup, type CatalogObject, type Stem } from '../lib/object-catalog';
import { Section } from './fields/Section';

export interface ObjectCatalogProps {
  draft: Template;
  onSelect(kind: string): void;
  update(change: (d: Template) => Template): void;
}

const GROUPS: readonly (CatalogGroup | 'all')[] = ['all', 'builtin', 'stock', 'model'];

/** Every object of the project, to add to this template: at the very start, or placed by the notes of a stem. */
export function ObjectCatalog({ draft, onSelect, update }: ObjectCatalogProps) {
  const t = useT('editor');
  const all = useMemo(() => catalogObjects(), []);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<CatalogGroup | 'all'>('all');
  const [count, setCount] = useState(3);
  const [stem, setStem] = useState<Stem | 'any'>('any');
  const [message, setMessage] = useState<string | null>(null);
  const shown = all.filter((o) => (group === 'all' || o.group === group) && o.name.toLowerCase().includes(query.trim().toLowerCase()));

  const add = (object: CatalogObject, mode: 'start' | 'notes'): void => {
    const result = addObject(draft, object, mode === 'start' ? { mode, count } : { mode, stem: stem === 'any' ? null : stem });
    if (!result.ok) {
      setMessage(t(`catalog.full.${result.reason}`));
      return;
    }
    update(() => result.template);
    onSelect(object.kind);
    setMessage(t(mode === 'start' ? 'catalog.addedStart' : 'catalog.addedNotes', { name: object.name }));
  };

  return (
    <Section title={t('catalog.title')}>
      <p className="text-xs opacity-70">{t('catalog.intro', { count: all.length })}</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col text-xs">
          {t('catalog.search')}
          <input className={CONTROL} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label className="flex flex-col text-xs">
          {t('catalog.group')}
          <select className={CONTROL} value={group} onChange={(e) => setGroup(e.target.value as CatalogGroup | 'all')}>
            {GROUPS.map((g) => (
              <option key={g} value={g}>
                {t(`catalog.group.${g}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-xs">
          {t('catalog.count')}
          <input className={`${CONTROL} w-20`} type="number" min={1} max={MAX_SCENERY_COUNT} value={count} onChange={(e) => setCount(Math.max(1, Math.min(MAX_SCENERY_COUNT, Number(e.target.value) || 1)))} />
        </label>
        <label className="flex flex-col text-xs">
          {t('catalog.stem')}
          <select className={CONTROL} value={stem} onChange={(e) => setStem(e.target.value as Stem | 'any')}>
            <option value="any">{t('catalog.stem.any')}</option>
            {STEMS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>
      {message && (
        <p role="status" className="text-xs text-[var(--mw-accent)]">
          {message}
        </p>
      )}
      <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto" aria-label={t('catalog.title')}>
        {shown.map((o) => (
          <li key={o.kind} className="flex items-center justify-between gap-2 rounded border border-white/10 p-2">
            <span className="flex min-w-0 flex-col text-sm">
              <span className="truncate font-medium">{o.group === 'builtin' ? t(`kind.${o.kind as (typeof BUILTIN_KINDS)[number]}`) : o.name}</span>
              <span className="text-xs opacity-70">
                {t(`catalog.group.${o.group}`)}
                {o.authored ? ` · ${t('inventory.authored')}` : ''}
              </span>
            </span>
            <span className="flex shrink-0 gap-1">
              <button type="button" className={`${BUTTON} !py-0.5 text-xs`} onClick={() => add(o, 'start')}>
                {t('catalog.addStart')}
              </button>
              <button type="button" className={`${BUTTON} !py-0.5 text-xs`} onClick={() => add(o, 'notes')}>
                {t('catalog.addNotes')}
              </button>
            </span>
          </li>
        ))}
        {shown.length === 0 && <li className="text-xs opacity-70">{t('catalog.none')}</li>}
      </ul>
    </Section>
  );
}
