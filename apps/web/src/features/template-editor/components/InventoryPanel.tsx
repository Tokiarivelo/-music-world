'use client';

import { useEffect, useMemo, useState } from 'react';
import { Icon, IconButton } from '@/components/ui';
import { useT } from '@/i18n';
import type { Template } from '@/templates/generated';
import { BUTTON, FOCUS } from '../consts/ui.consts';
import { addEngineRecipe, engineRecipeKind } from '../lib/engine-recipe';
import { engineObjects, templateObjects } from '../lib/inventory-model';
import { startObjectDrag } from '../lib/object-drag';
import { fetchModelAssets, modelOriginOf, usesImportedModel, type ModelAssetInfo } from '../lib/model-origin';
import { Section } from './fields/Section';
import { EngineThumb } from './EngineThumb';
import { ObjectThumb } from './ObjectThumb';

export interface InventoryPanelProps {
  draft: Template;
  selected: string | null;
  onSelect(kind: string): void;
  /** The "Place on the world" button of a card: the keyboard and click route to what dragging does. */
  onPlace?(kind: string): void;
  update(change: (d: Template) => Template): void;
}

/** Every object the template uses, with a thumbnail, its role and where it is used. */
export function InventoryPanel({ draft, selected, onSelect, onPlace, update }: InventoryPanelProps) {
  const t = useT('editor');
  const [onlyNotYet, setOnlyNotYet] = useState(false);
  const all = useMemo(() => templateObjects(draft), [draft]);
  const originLabel = (o: (typeof all)[number]): string => {
    const origin = modelOriginOf(o, assets);
    if (origin?.kind === 'imported') return ` · ${t('inventory.imported')}${origin.license ? ` · ${origin.license}` : ''}${origin.author ? ` · ${t('inventory.by', { author: origin.author })}` : ''}`;
    return origin?.kind === 'authored' ? ` · ${t('inventory.authored')}` : '';
  };
  const objects = onlyNotYet ? all.filter((o) => o.editState === 'not-yet') : all;
  const engine = useMemo(() => engineObjects(draft), [draft]);
  const [assets, setAssets] = useState<ReadonlyMap<string, ModelAssetInfo>>(new Map());
  const importedUsed = useMemo(() => usesImportedModel(all), [all]);
  useEffect(() => {
    if (!importedUsed) return;
    let alive = true;
    void fetchModelAssets().then((m) => alive && setAssets(m));
    return () => {
      alive = false;
    };
  }, [importedUsed]);
  return (
    <>
    <Section title={t('inventory.title')} help={t('help.inventory')}>
      <p className="text-xs text-[var(--mw-text-muted)]">{t('inventory.count', { count: objects.length })}</p>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={onlyNotYet} onChange={(e) => setOnlyNotYet(e.target.checked)} />
        {t('inventory.filter.notYet')}
      </label>
      <ul className="flex flex-col gap-2">
        {objects.map((o) => (
          <li
            key={o.kind}
            draggable
            onDragStart={(e) => startObjectDrag(e, o.kind)}
            className={`flex cursor-grab items-center gap-1 rounded-[var(--mw-r-md)] border bg-[var(--mw-surface-2)] pr-2 active:cursor-grabbing ${selected === o.kind ? 'border-[var(--mw-primary)]' : 'border-[var(--mw-border)]'}`}
          >
            <button
              type="button"
              aria-pressed={selected === o.kind}
              onClick={() => onSelect(o.kind)}
              className={`flex min-w-0 flex-1 items-center gap-3 rounded-[var(--mw-r-md)] p-2 text-left hover:bg-[var(--mw-surface)] ${FOCUS}`}
            >
              <ObjectThumb template={draft} object={o} />
              <span className="flex min-w-0 flex-col text-sm">
                <span className="truncate font-medium">{o.name}</span>
                <span className="text-xs text-[var(--mw-text-muted)]">
                  {t(`inventory.role.${o.role}`)} · {t(`inventory.origin.${o.origin}`)}
                  {originLabel(o)}
                  {o.customised ? ` · ${t('inventory.customised')}` : ''}
                  {` · `}<span data-testid="edit-badge">{t(`inventory.edit.${o.editState}`)}</span>
                </span>
                {o.replaces && <span className="text-xs text-[var(--mw-primary-text)]">{t('inventory.engine.replaces', { name: t(`inventory.engine.item.${o.replaces}`) })}</span>}
                <span className="text-xs text-[var(--mw-text-muted)]">
                  {t('inventory.usage', { mappings: o.usage.mappings, scenery: o.usage.scenery, zones: o.usage.zones })}
                </span>
              </span>
            </button>
            {onPlace && (
              <IconButton label={t('placed.placeOn', { name: o.name })} size="sm" onClick={() => onPlace(o.kind)}>
                <Icon name="pointer" size={16} />
              </IconButton>
            )}
          </li>
        ))}
        {objects.length === 0 && <li className="text-xs text-[var(--mw-text-muted)]">{t('inventory.empty')}</li>}
      </ul>
    </Section>
    {engine.length > 0 && (
      <Section title={t('inventory.engine.title')}>
        <p className="text-xs text-[var(--mw-text-muted)]">{t(`inventory.engine.intro.${engine[0]!.group}`)}</p>
        <ul className="flex flex-col gap-2" aria-label={t('inventory.engine.title')}>
          {engine.map((o) => {
            const name = t(`inventory.engine.item.${o.id}`);
            return (
              <li key={o.id} className="flex items-center gap-3 rounded-[var(--mw-r-md)] border border-[var(--mw-border)] p-2">
                <EngineThumb object={o} color={draft.palette.primary} name={name} />
                <span className="flex min-w-0 flex-col text-sm">
                  <span className="truncate font-medium">{name}</span>
                  <span className="text-xs text-[var(--mw-text-muted)]">{t(o.recipe ? 'inventory.engine.badgeEditable' : o.control ? `inventory.engine.control.${o.control}` : 'inventory.engine.badge')}</span>
                  {o.recipe && (
                    <button
                      type="button"
                      className={`${BUTTON} mt-1 self-start !py-0.5 text-xs`}
                      onClick={() => {
                        const existing = engineRecipeKind(draft, o.recipe!);
                        if (existing) return onSelect(existing);
                        const made = addEngineRecipe(draft, o.recipe!);
                        if (!made) return;
                        update(() => made.template);
                        onSelect(made.kind);
                      }}
                    >
                      {t(engineRecipeKind(draft, o.recipe) ? 'inventory.engine.editRecipe' : 'inventory.engine.makeRecipe')}
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </Section>
    )}
    </>
  );
}
